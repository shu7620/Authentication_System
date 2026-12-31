import { User } from "../models/User.js";
import { OAuthAccount } from "../models/OAuthAccount.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { redisClient } from "../config/redis.js";
import { logAuditEvent } from "../utils/auditLogger.js";
import { generatePKCE, generateOAuthState } from "../utils/pkce.js";
import {
  generateFamilyId,
  generateRefreshToken,
  hashToken,
  getRefreshCookieOptions,
} from "../utils/tokens.js";
import { getAuthConfig } from "../core/config.js";

const PROVIDERS = {
  google: {
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scope: "openid email profile",
    getClientId: () =>
      getAuthConfig().oauth?.google?.clientId || process.env.GOOGLE_CLIENT_ID,
    getClientSecret: () =>
      getAuthConfig().oauth?.google?.clientSecret ||
      process.env.GOOGLE_CLIENT_SECRET,
  },
  github: {
    authUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scope: "read:user user:email",
    getClientId: () =>
      getAuthConfig().oauth?.github?.clientId || process.env.GITHUB_CLIENT_ID,
    getClientSecret: () =>
      getAuthConfig().oauth?.github?.clientSecret ||
      process.env.GITHUB_CLIENT_SECRET,
  },
};

/**
// * Fetches normalized { providerAccountId, email, emailVerified } from the provider.
 */
const fetchProviderProfile = async (provider, accessToken) => {
  if (provider === "google") {
    const res = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );
    if (!res.ok) throw new Error("Failed to fetch Google Profile");
    const data = res.json();
    return {
      providerAccountId: String(data.sub),
      email: data.email?.toLowerCase(),
      emailVerified: Boolean(data.email_verified),
    };
  }

  //* GitHub: fetch user ID + primary verified email

  const [userRes, emailRes] = await Promise.all([
    fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/vnd.github+json",
      },
    }),
    fetch("https://api.github.com/user/emails", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/vnd.github+json",
      },
    }),
  ]);

  if (!userRes.ok || !emailRes.ok) {
    throw new Error("Failed to fetch GitHub profile");
  }

  const userData = await userRes.json();
  const emails = await emailRes.json();

  const primary =
    emails.find((e) => e.primary && e.verified) ||
    emails.find((e) => e.verified);

  return {
    providerAccountId: String(userData.id),
    email: primary?.email?.toLowerCase(),
    emailVerified: Boolean(primary?.verified),
  };
};

/**
// * GET /api/auth/oauth/:provider
// * Step 1: Generates PKCE + state, caches in Redis, redirects browser to provider.
 */

export const startOAuth = async (req, res) => {
  try {
    const { backendUrl: BACKEND_URL, clientUrl: CLIENT_URL } = getAuthConfig();
    const provider = req.params.provider?.toLowerCase();
    const config = PROVIDERS[provider];

    if (!config || !config.getClientId() || !config.getClientSecret()) {
      return res.status(400).json({
        error: `OAuth provider '${provider} is not configured'`,
      });
    }

    const state = generateOAuthState();
    const { codeVerifier, codeChallenge } = generatePKCE();
    const redirectUri = `${BACKEND_URL}/api/auth/oauth/${provider}/callback`;

    //* Store state + PKCE verifier in Redis for 5 minutes
    await redisClient.set(
      `oauth:state:${state}`,
      JSON.stringify({ provider, codeVerifier, redirectUri }),
      "EX",
      300,
    );

    const params = new URLSearchParams({
      client_id: config.getClientId(),
      redirect_uri: redirectUri,
      response_type: "code",
      scope: config.scope,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
    });

    return res.redirect(`${config.authUrl}?${params.toString()}`);
  } catch (error) {
    console.error("OAuth start error:", error);
    return res.redirect(`${CLIENT_URL}/login?error=oauth_start_failed`);
  }
};

/**
// * GET /api/auth/oauth/:provider/callback
// * Step 2: Validates state, exchanges code + code_verifier, links/creates user,
// * sets HttpOnly refreshToken cookie, and redirects to React /oauth-callback.
 */

export const oauthCallback = async (req, res) => {
  try {
    const { clientUrl: CLIENT_URL, refreshTokenTtlDays } = getAuthConfig();
    const REFRESH_TTL_SECONDS = Number(refreshTokenTtlDays || 7) * 24 * 60 * 60;
    const provider = req.params.provider?.toLowerCase();
    const { code, state } = req.query;
    const config = PROVIDERS[provider];

    if (!config || !code || !state) {
      return res.redirect(`${CLIENT_URL}/login?error=oauth_invalid_callback`);
    }

    //* 1. validate & consume Redis state(CSRF defense)
    const stateRaw = await redisClient.get(`oauth:state:${state}`);
    if (!stateRaw) {
      return res.redirect(`${CLIENT_URL}/login?error=oauth_state_expired`);
    }
    await redisClient.del(`oauth:state:${state}`);

    const saved = JSON.parse(stateRaw);
    if (saved.provider !== provider) {
      return res.redirect(`${CLIENT_URL}/login?error=oauth_provider_mismatch`);
    }

    //* 2. Exchange authorization code + PCKE code_verifier for provider access token
    const tokenRes = await fetch(config.tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        client_id: config.getClientId(),
        client_secret: config.getClientSecret(),
        code: String(code),
        redirect_uri: saved.redirectUri,
        grant_type: "authorization_code",
        code_verifier: saved.codeVerifier,
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      console.error("Google token exchange failed:", {
        status: tokenRes.status,
        error: tokenData,
      });
      return res.redirect(
        `${CLIENT_URL}/login?error=oauth_token_exchange_failed`,
      );
    }

    //* 3. Fetch Verified profile from Google/Github
    const profile = await fetchProviderProfile(
      provider,
      tokenData.access_token,
    );
    if (!profile.email || !profile.emailVerified) {
      return res.redirect(`${CLIENT_URL}/login?error=oauth_email_unverified`);
    }

    //* 4.Find existing OauthAccount or safely link/create User
    let oauthAccount = await OAuthAccount.findOne({
      provider,
      providerAccountId: profile.providerAccountId,
    });

    let user;
    if (oauthAccount) {
      user = await User.findOne({ _id: oauthAccount.userId, isDeleted: false });
    } else {
      //* safe Account linking: match existing user by verified email
      user = await User.findOne({ email: profile.email, isDeleted: false });
      const wasExistingUser = Boolean(user);

      if (!user) {
        user = await User.create({
          email: profile.email,
          isEmailVerified: true, //*verified by Google/Github
        });
      } else if (!user.isEmailVerified) {
        user.isEmailVerified = true;
        await user.save();
      }

      oauthAccount = await OAuthAccount.create({
        userId: user._id,
        provider,
        providerAccountId: profile.providerAccountId,
        email: profile.email,
      });

      if (wasExistingUser) {
        await logAuditEvent({
          userId: user._id,
          event: "OAUTH_LINKED",
          req,
          metadata: { provider },
        });
      }
    }

    if (!user) {
      return res.redirect(`${CLIENT_URL}/login?error=user_not_found`);
    }

    //* 5. Issue our standard rotating Refresh Token inside HttpOnly cookie

    const rawRefreshToken = generateRefreshToken();
    const tokenHash = hashToken(rawRefreshToken);
    const familyId = generateFamilyId();
    const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

    await RefreshToken.create({
      userId: user._id,
      tokenHash,
      familyId,
      userAgent: req.headers["user-agent"] || "unknown",
      ipAddress: req.ip || "unknown",
      expiresAt,
    });

    await redisClient.set(
      `rt:${tokenHash}`,
      JSON.stringify({ userId: user._id.toString(), familyId }),
      "EX",
      REFRESH_TTL_SECONDS,
    );

    await logAuditEvent({
      userId: user._id,
      event: "OAUTH_LOGIN_SUCCESS",
      req,
      metadata: { provider },
    });

    res.cookie("refreshToken", rawRefreshToken, getRefreshCookieOptions());

    //* Redirect back to frontend; AuthContext restores the Access JWT via /refresh
    return res.redirect(`${CLIENT_URL}/dashboard`);
  } catch (error) {
    console.error("OAuth callback error:", error);
    return res.redirect(`${CLIENT_URL}/login?error=oauth_failed`);
  }
};
