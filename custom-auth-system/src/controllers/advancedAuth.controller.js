import crypto from "crypto";
import { generateSecret, generateURI, verifySync } from "otplib";
import QRCode from "qrcode";
import { User } from "../models/User.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { redisClient } from "../config/redis.js";
import {
  signAccessToken,
  generateRefreshToken,
  generateFamilyId,
  hashToken,
  getRefreshCookieOptions,
} from "../utils/tokens.js";
import { logAuditEvent } from "../utils/auditLogger.js";
import { AuditLog } from "../models/AuditLog.js";
import { getAuthConfig } from "../core/config.js";

/**
// * Generates 8 single-use human-readable recovery codes (e.g., "a1b2-c3d4").
// * Returns both the raw codes (to show the user ONCE) and their SHA-256 hashes (for DB).
 */

const generateRecoveryCodes = (count = 8) => {
  const rawCodes = [];
  const hashedCodes = [];

  for (let i = 0; i < count; i++) {
    const raw = `${crypto.randomBytes(2).toString("hex")}-${crypto
      .randomBytes(2)
      .toString("hex")}`;

    rawCodes.push(raw);
    hashedCodes.push(hashToken(raw));
  }

  return { rawCodes, hashedCodes };
};

// ==========================================
// 1. TOTP 2FA Setup & Verification
// ==========================================

/**
// * POST /api/auth/2fa/setup
// * Protected route: generates a TOTP secret & QR code data URL.
// * Does NOT enable 2FA yet—user must confirm a 6-digit code in /2fa/enable first.
 */
export const setup2FA = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found" });

    if (user.twoFactorEnabled) {
      return res.status(400).json({ error: "2FA is already enabled" });
    }

    const secret = generateSecret();
    const otpauthUrl = generateURI({
      issuer: "CustomAuthSystem",
      label: user.email,
      secret,
    });
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

    //* save temporarily (twoFactorEnabled stays false until verified)
    user.twoFactorSecret = secret;
    await user.save();

    return res.status(200).json({
      qrCodeDataUrl,
      manualEntryKey: secret, //* Fallback if the user can't scan the QR code
    });
  } catch (error) {
    console.log("2FA setup error: ", error);
    return res.status(500).json({
      error: "Internal server error.",
    });
  }
};

/**
// * POST /api/auth/2fa/enable
// * Protected route: verifies the first 6-digit TOTP code, enables 2FA,
// * and returns 8 single-use recovery codes (shown ONLY once).
 */
export const enable2FA = async (req, res) => {
  try {
    const { code } = req.body;
    if (!code || typeof code !== "string") {
      return res
        .status(400)
        .json({ error: "6-digit authenticator code required." });
    }

    const user = await User.findById(req.user.id).select("+twoFactorSecret");
    if (!user || !user.twoFactorSecret) {
      return res.status(400).json({ error: "Please run 2FA setup first" });
    }

    const isValid = verifySync({
      token: code.trim(),
      secret: user.twoFactorSecret,
    }).valid;
    if (!isValid) {
      return res.status(400).json({ error: "Invalid authenticator code" });
    }

    const { rawCodes, hashedCodes } = generateRecoveryCodes(8);

    user.twoFactorEnabled = true;
    user.twoFactorRecoveryCodes = hashedCodes;
    await user.save();

    await logAuditEvent({
      userId: user._id,
      event: "2FA_ENABLED",
      req,
    });

    return res.status(200).json({
      message: "2FA enabled successfully. Save these recovery codes safely.",
      recoveryCodes: rawCodes,
    });
  } catch (error) {
    console.error("2FA enable error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

/**
// * POST /api/auth/2fa/verify-login
// * Public route (completes a login challenge): accepts the temporary challengeToken
// * returned by /login + either a 6-digit TOTP code OR a single-use recovery code.
 */

export const verify2FALogin = async (req, res) => {
  try {
    const { challengeToken, code, recoveryCode } = req.body;
    if (!challengeToken || (!code && !recoveryCode)) {
      return res.status(400).json({
        error:
          "Challenge token and either a 2FA code or recovery code are required",
      });
    }

    const userId = await redisClient.get(`2fa_challenge:${challengeToken}`);
    if (!userId) {
      await logAuditEvent({ userId: user._id, event: "2FA_LOGIN_FAILED", req });
      return res
        .status(401)
        .json({ error: "2FA challenge expired or invalid" });
    }

    const user = await User.findOne({ _id: userId, isDeleted: false }).select(
      "+twoFactorSecret +twoFactorRecoveryCodes",
    );
    if (!user || !user.twoFactorEnabled) {
      await logAuditEvent({ userId: user._id, event: "2FA_LOGIN_FAILED", req });
      return res.status(401).json({ error: "Invalid session" });
    }
    let verified = false;

    if (code) {
      verified = verifySync({
        token: String(code).trim(),
        secret: user.twoFactorSecret,
      }).valid;
    } else if (recoveryCode) {
      const hashedInput = hashToken(String(recoveryCode).trim().toLowerCase());
      const index = user.twoFactorRecoveryCodes.indexOf(hashedInput);
      if (index !== -1) {
        verified = true;
        //* Burn the single-use recovery code immediately
        user.twoFactorRecoveryCodes.splice(index, 1);
        await user.save();
      }
    }

    if (!verified) {
      await logAuditEvent({ userId: user._id, event: "2FA_LOGIN_FAILED", req });
      return res.status(401).json({ error: "Invalid 2FA or recovery code" });
    }
    //* Consume the challenge token so it cannot be replayed
    await redisClient.del(`2fa_challenge:${challengeToken}`);

    //* Issue normal access JWT+Rotating Refresh Token cookie
    const accessToken = signAccessToken(user);
    const rawRefreshToken = generateRefreshToken();
    const tokenHash = hashToken(rawRefreshToken);
    const familyId = generateFamilyId();
    const { refreshTokenTtlDays } = getAuthConfig();
    const REFRESH_TTL_SECONDS = Number(refreshTokenTtlDays || 7) * 24 * 60 * 60;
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

    res.cookie("refreshToken", rawRefreshToken, getRefreshCookieOptions());

    await logAuditEvent({
      userId: user._id,
      event: recoveryCode ? "RECOVERY_CODE_USED" : "2FA_LOGIN_SUCCESS",
      req,
    });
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
    console.error("2FA login verify error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

// ==========================================
// 2. Active Sessions Management
// ==========================================

/**
// * GET /api/auth/sessions
// * Returns all active (non-revoked, non-expired) device sessions for the logged-in user.
 */

export const getActivesessions = async (req, res) => {
  try {
    const sessions = await RefreshToken.find({
      userId: req.user.id,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    })
      .select("familyId userAgent ipAddress createdAt expiresAt -_id")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({ sessions });
  } catch (error) {
    console.error("Get sessions error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

/**
// * DELETE /api/auth/sessions/:familyId
// * Remotely revokes a specific device session belonging to the logged-in user.
 */

export const revokeSession = async (req, res) => {
  try {
    const { familyId } = req.params;

    const tokens = await RefreshToken.find({
      userId: req.user.id,
      familyId,
    }).select("tokenHash");

    if (tokens.length === 0) {
      return res.status(404).json({ error: "Session not found" });
    }

    await RefreshToken.updateMany(
      { userId: req.user.id, familyId },
      { isRevoked: true },
    );

    const redisKeys = tokens.map((t) => `rt:${t.tokenHash}`);
    await redisClient.del(...redisKeys);

    await logAuditEvent({
      userId: req.user.id,
      event: "SESSION_REVOKED",
      req,
      metadata: { familyId },
    });
    return res.status(200).json({ message: "Session revoked successfully" });
  } catch (error) {
    console.error("Revoke session error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

/**
// * GET /api/auth/audit-logs
// * Returns the authenticated user's most recent security activity (max 25).
 */

export const getMyAuditLogs = async (req, res) => {
  try {
    const logs = await AuditLog.find({
      userId: req.user.id,
    })
      .select("event ipAddress userAgent metadata createdAt -_id")
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();

    return res.status(200).json({ logs });
  } catch (error) {
    console.error("Get audit logs error: ", error);
    return res.status(500).json({
      error: "Internal Server error",
    });
  }
};
