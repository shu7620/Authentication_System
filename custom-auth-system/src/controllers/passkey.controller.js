import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { User } from "../models/User.js";
import { Passkey } from "../models/Passkey.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { redisClient } from "../config/redis.js";
import { logAuditEvent } from "../utils/auditLogger.js";
import {
  signAccessToken,
  generateFamilyId,
  generateRefreshToken,
  hashToken,
  getRefreshCookieOptions,
} from "../utils/tokens.js";
import { getAuthConfig } from "../core/config.js";

// ==========================================
//* 1. Register a New Passkey (Logged-In User)
// ==========================================

/**
// * POST /api/auth/passkey/register/options
// * Generates a cryptographic challenge for the browser's navigator.credentials.create()
 */
export const getRegistrationOptions = async (req, res) => {
  try {
    const { webauthn } = getAuthConfig();
    const RP_NAME =
      webauthn?.rpName || process.env.WEBAUTHN_RP_NAME || "AuthEngine";
    const RP_ID = webauthn?.rpId || process.env.WEBAUTHN_RP_ID || "localhost";
    const user = await User.findById(req.user.id).select("email");
    if (!user) return res.status(404).json({ error: "User not found" });

    const existingPasskeys = await Passkey.find({ userId: user._id }).lean();

    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: RP_ID,
      userName: user.email,
      //* Exclude already-registered keys so the same device isn't registered twice
      excludeCredentials: existingPasskeys.map((pk) => ({
        id: pk.credentialID,
        transports: pk.transports,
      })),
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
    });

    //* save one-time challenge in Redis for 5 min
    await redisClient.set(
      `webauthn:reg:${user._id}`,
      options.challenge,
      "EX",
      300,
    );

    return res.status(200).json(options);
  } catch (error) {
    console.error("Passkey register options error:", error);
    return res.status(500).json({ error: "Could not start passkey setup" });
  }
};

/**
// * POST /api/auth/passkey/register/verify
// * Verifies the signed attestation from the device and saves the public key.
 */

export const verifyRegistration = async (req, res) => {
  try {
    const { webauthn } = getAuthConfig();
    const RP_ID = webauthn?.rpId || process.env.WEBAUTHN_RP_ID || "localhost";
    const EXPECTED_ORIGIN =
      webauthn?.origin ||
      process.env.WEBAUTHN_ORIGIN ||
      "http://localhost:5173";
    const { response, deviceName } = req.body;
    const expectedChallenge = await redisClient.get(
      `webauthn:reg:${req.user.id}`,
    );

    if (!expectedChallenge) {
      return res.status(400).json({
        error: "Registration challenge expired. Please try again.",
      });
    }

    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge,
      expectedOrigin: EXPECTED_ORIGIN,
      expectedRPID: RP_ID,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return res.status(400).json({ error: "Passkey verification failed" });
    }

    const { credential } = verification.registrationInfo;

    await Passkey.create({
      userId: req.user.id,
      credentialID: credential.id,
      publicKey: Buffer.from(credential.publicKey),
      counter: credential.counter,
      deviceName: (deviceName || "Passkey Device").slice(0, 60),
      transports: response.response?.transports || [],
    });

    //* consume challenge immediately
    await redisClient.del(`webauthn:reg:${req.user.id}`);

    await logAuditEvent({
      userId: req.user.id,
      event: "PASSKEY_REGISTERED",
      req,
      metadata: { deviceName: deviceName || "Passkey Device" },
    });

    return res
      .status(201)
      .json({ message: "Passkey registered successfully!" });
  } catch (error) {
    console.error("Passkey register verify error:", error);
    return res.status(400).json({ error: "Passkey registration failed" });
  }
};

// ==========================================
// 2. Passwordless Login with a Passkey
// ==========================================

/**
// * POST /api/auth/passkey/login/options
// * Generates a login challenge (works with email OR discoverable/usernameless flow).
 */

export const getLoginOptions = async (req, res) => {
  try {
    const { webauthn } = getAuthConfig();
    const RP_ID = webauthn?.rpId || process.env.WEBAUTHN_RP_ID || "localhost";
    const email = req.body?.email?.trim().toLowerCase();
    let allowCredentials = [];

    if (email) {
      const user = await User.findOne({ email, isDeleted: false }).select(
        "_id",
      );
      if (user) {
        const userPasskeys = await Passkey.find({ userId: user._id }).lean();
        allowCredentials = userPasskeys.map((pk) => ({
          id: pk.credentialID,
          transports: pk.transports,
        }));
      }
    }

    const options = await generateAuthenticationOptions({
      rpID: RP_ID,
      allowCredentials,
      userVerification: "preferred",
    });

    //* key the challenge by a random session id returned to the client
    const challengeKey = generateRefreshToken();
    await redisClient.set(
      `webauthn:auth:${challengeKey}`,
      options.challenge,
      "EX",
      300,
    );

    return res.status(200).json({ options, challengeKey });
  } catch (error) {
    console.error("Passkey login options error:", error);
    return res.status(500).json({ error: "Could not start passkey login" });
  }
};

/**
// * POST /api/auth/passkey/login/verify
// * Verifies the device's cryptographic signature and issues Access JWT + Refresh Cookie.
 */
export const verifyLogin = async (req, res) => {
  try {
    const { webauthn, refreshTokenTtlDays } = getAuthConfig();
    const RP_ID = webauthn?.rpId || process.env.WEBAUTHN_RP_ID || "localhost";
    const EXPECTED_ORIGIN =
      webauthn?.origin ||
      process.env.WEBAUTHN_ORIGIN ||
      "http://localhost:5173";
    const REFRESH_TTL_SECONDS = Number(refreshTokenTtlDays || 7) * 24 * 60 * 60;
    const { response, challengeKey } = req.body;
    if (!response?.id || !challengeKey) {
      return res.status(400).json({
        error: "Missing passkey login payload",
      });
    }

    const expectedChallenge = await redisClient.get(
      `webauthn:auth:${challengeKey}`,
    );
    if (!expectedChallenge) {
      return res.status(401).json({ error: "passkey challenge expired" });
    }

    const passkey = await Passkey.findOne({ credentialID: response.id });
    if (!passkey) {
      return res.status(401).json({ error: "Passkey not recognized" });
    }

    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: EXPECTED_ORIGIN,
      expectedRPID: RP_ID,
      credential: {
        id: passkey.credentialID,
        publicKey: new Uint8Array(passkey.publicKey),
        counter: passkey.counter,
        transports: passkey.transports,
      },
    });

    if (!verification.verified) {
      return res.status(401).json({ error: "Passkey authentication failed" });
    }

    //* Update monotonic sign counter to guard against cloned keys
    passkey.counter = verification.authenticationInfo.newCounter;
    await passkey.save();

    //* consume challenge immediately
    await redisClient.del(`webauthn:auth:${challengeKey}`);

    const user = await User.findOne({ _id: passkey.userId, isDeleted: false });
    if (!user) {
      return res.status(404).json({
        error: "User account not found",
      });
    }

    //* Issue normal Access JWT + rotating Refersh Token cookie
    const accessToken = signAccessToken(user);
    const rawRefreshToken = generateRefreshToken();
    const tokenHash = hashToken(rawRefreshToken);
    const familyId = generateFamilyId();
    const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

    await RefreshToken.create({
      userId: user._id,
      tokenHash,
      familyId,
      userAgent: req.header["user-agent"] || "unknown",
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
      event: "PASSKEY_LOGIN_SUCCESS",
      req,
      metadata: { deviceName: passkey.deviceName },
    });

    res.cookie("refreshToken", rawRefreshToken, getRefreshCookieOptions());

    return res.status(200).json({
      accessToken,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
        twoFactorEnabled: user.twoFactorEnabled,
      },
    });
  } catch (error) {
    console.error("Passkey login verify error:", error);
    return res.status(401).json({ error: "Passkey authentication failed" });
  }
};

// ==========================================
//* 3. List & Remove User's Passkeys
// ==========================================
export const listPasskeys = async (req, res) => {
  const passkeys = await Passkey.find({ userId: req.user.id })
    .select("deviceName createdAt _id")
    .sort({ createdAt: -1 })
    .lean();

  return res.status(200).json({ passkeys });
};

export const deletePasskey = async (req, res) => {
  const deleted = await Passkey.findOneAndDelete({
    _id: req.params.id,
    userId: req.user.id,
  });
  if (!deleted) return res.status(404).json({ error: "Passkey not found" });

  return res.status(200).json({ message: "Passkey removed" });
};
