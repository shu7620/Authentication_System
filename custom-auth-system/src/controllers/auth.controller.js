import { User } from "../models/User.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import {
  registerSchema,
  loginSchema,
  emailOnlySchema,
  verifyEmailSchema,
  resetPasswordSchema,
} from "../validators/auth.validator.js";
import { RefreshToken } from "../models/RefreshToken.js";

import { redisClient } from "../config/redis.js";
import {
  signAccessToken,
  generateRefreshToken,
  generateFamilyId,
  getRefreshCookieOptions,
  hashToken,
} from "../utils/tokens.js";
import { VerificationToken } from "../models/VerificationToken.js";
import { sendEmail } from "../utils/email.js";
import {
  isLoginLocked,
  recordFailedLogin,
  clearFailedLogins,
} from "../utils/loginAttempts.js";
import {
  verificationEmailTemplate,
  passwordResetEmailTemplate,
} from "../utils/emailTemplates.js";
import { logAuditEvent } from "../utils/auditLogger.js";
import { getAuthConfig } from "../core/config.js";

/**
// * Helper: Revokes EVERY active session for a user across all devices.
// * 1. Increments user.tokenVersion so all existing Access JWTs fail requireAuth.
// * 2. Updates the Redis tokenVersion cache immediately.
// * 3. Marks all RefreshTokens in MongoDB as revoked & removes them from Redis.
 */

const revokeAllUserSessions = async (userId) => {
  const updateUser = await User.findByIdAndUpdate(
    userId,
    { $inc: { tokenVersion: 1 } },
    { new: true },
  ).select("tokenVersion");

  if (updateUser) {
    //* keep redis cache in sync so old access JWTs are rejected immediately
    await redisClient.set(
      `user:tv:${userId}`,
      String(updateUser.tokenVersion),
      "EX",
      300,
    );
  }

  const activeTokens = await RefreshToken.find({
    userId,
    isRevoked: false,
  }).select("tokenHash");

  if (activeTokens.length > 0) {
    await RefreshToken.updateMany(
      { userId, isRevoked: false },
      { isRevoked: true },
    );

    const redisKeys = activeTokens.map((t) => `rt:${t.tokenHash}`);
    await redisClient.del(...redisKeys);
  }
};

/**
// * Helper: Creates a single-use hashed verification/reset token.
// * Deletes any older unused tokens of the same type for this user.
*/

const issueVerificationToken = async (userId, type, ttlMinutes) => {
  //* Invalidate any previous pending tokens of the same type
  await VerificationToken.deleteMany({ userId, type });

  const rawToken = generateRefreshToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  await VerificationToken.create({
    userId,
    tokenHash,
    type,
    expiresAt,
  });

  return rawToken;
};

export const register = async (req, res) => {
  try {
    // * 1. validate and sanitize req body using zod schema
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { email, password } = parsed.data;

    // * 2. Check if a user with this email already exists
    const existingUser = await User.findOne({ email }).lean();

    if (existingUser) {
      //* Timing-attack & enumeration defense:
      //* Still run hashPassword() so this branch takes roughly the same time
      //* as a real registration, and return the exact same generic response.
      await hashPassword(password);
      return res.status(201).json({
        message:
          "Registration request received. If the email is eligible, please check your inbox to verify your account.",
      });
    }

    // * 3. hash the password with Argon2id
    const passwordHash = await hashPassword(password);

    // * 4. Create the user in MongoDB
    // * Never accept `role` from req.body (prevents Mass Assignment attacks!)
    const newUser = await User.create({
      email,
      passwordHash,
      // * role defaults to "user" from the Mongodb schema
    });

    //* Audit Logging
    await logAuditEvent({ userId: newUser._id, event: "REGISTER", req });

    const rawVerifyToken = await issueVerificationToken(
      newUser._id,
      "EMAIL_VERIFICATION",
      60 * 24, //* 24 hrs
    );
    const { clientUrl: CLIENT_URL } = getAuthConfig();
    const verifyUrl = `${CLIENT_URL}/verify-email?token=${rawVerifyToken}`;
    const emailContent = verificationEmailTemplate(verifyUrl);

    await sendEmail({
      to: email,
      ...emailContent,
    });

    // * 5. Return a generic success response without exposing internal fields
    return res.status(201).json({
      message:
        "Registration request received. If the email is eligible, please check your inbox to verify your account.",
    });
  } catch (err) {
    // * Handle MongoDB duplicate key race condition (error code 11000)
    // * This happens if two simultaneous requests try to register the same email
    // * and both pass the initial User.findOne() check at the same millisecond.

    if (err.code === 11000) {
      return res.status(201).json({
        message:
          "Registration request received. If the email is eligible, please check your inbox to verify your account.",
      });
    }
    console.log("Register error: ", err);
    return res.status(500).json({ error: "Internal Server error" });
  }
};

export const login = async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid Credentials" });
    }

    const { email, password } = parsed.data;

    const ip = req.ip || "unknown";

    if (await isLoginLocked(email, ip)) {
      //* Audit logging
      await logAuditEvent({
        userId: null,
        event: "LOGIN_LOCKED",
        req,
        metadata: { email },
      });
      return res.status(429).json({
        error:
          "Too many failed attempts for this account. Try again in 15 minutes.",
      });
    }

    //* Explicitly include passwordhash because schema has select: false
    const user = await User.findOne({ email, isDeleted: false }).select(
      "+passwordHash",
    );

    if (!user) {
      //* Timing-attack defense: run a dummy hash verification so response time
      //* matches the branch where the user actually exists.
      await hashPassword(password);
      await recordFailedLogin(email, ip);
      //* Audit logging
      await logAuditEvent({
        userId: user?._id || null,
        event: "LOGIN_FAILED",
        req,
        metadata: { email },
      });

      return res.status(401).json({ error: "Invalid email or password" });
    }

    const isPasswordValid = await verifyPassword(user.passwordHash, password);
    if (!isPasswordValid) {
      await recordFailedLogin(email, ip);
      await logAuditEvent({
        userId: user._id,
        event: "LOGIN_FAILED",
        req,
        metadata: { email, reason: "invalid_password" },
      });
      return res.status(401).json({ error: "Invalid email or password" });
    }

    await clearFailedLogins(email, ip);

    //* If 2FA is enabled, pause login and return a 5-minute challenge token
    if (user.twoFactorEnabled) {
      const challengeToken = generateRefreshToken();
      await redisClient.set(
        `2fa_challenge:${challengeToken}`,
        user._id.toString(),
        "EX",
        300, //* 5 minutes to enter the 6-digit code
      );

      //* Audit Logging
      await logAuditEvent({
        userId: user?._id || null,
        event: "LOGIN_SUCCESS",
        req,
      });

      return res.status(200).json({
        require2FA: true,
        challengeToken,
        message:
          "Please provide your 6-digit authenticator code or recovery code.",
      });
    }

    //* Audit Logging
    await logAuditEvent({
      userId: user?._id || null,
      event: "LOGIN_SUCCESS",
      req,
    });

    //* Issue Tokens
    const accessToken = signAccessToken(user);
    const rawrefreshToken = generateRefreshToken();
    const tokenHash = hashToken(rawrefreshToken);
    const familyId = generateFamilyId();
    const REFRESH_TTL_SECONDS =
      Number(getAuthConfig().refreshTokenTtlDays || 7) * 24 * 60 * 60;
    const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

    //* 1. Persist refresh token hash in MongoDB (for audit & reuse detection)
    await RefreshToken.create({
      userId: user._id,
      tokenHash,
      familyId,
      userAgent: req.headers["user-agent"] || "unknown",
      ipAddress: req.ip || "unknown",
      expiresAt,
    });

    //* 2. Store active token hash in Redis for fast lookup
    await redisClient.set(
      `rt:${tokenHash}`,
      JSON.stringify({ userId: user._id.toString(), familyId }),
      "EX",
      REFRESH_TTL_SECONDS,
    );

    //* 3. Send Refresh Token in an HttpOnly cookie & Access Token in JSON body
    res.cookie("refreshToken", rawrefreshToken, getRefreshCookieOptions());

    return res.status(200).json({
      accessToken,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
      },
    });
  } catch (error) {
    console.error("Login error: ", error);
    return res.status(500).json({ error: "Internal Server error" });
  }
};

// export const refresh = async (req, res) => {
//   try {
//     const rawToken = req.cookies?.refreshToken;
//     // console.log("Raw Refresh Token:", rawToken);
//     if (!rawToken) {
//       return res.status(401).json({ error: "Refresh token missing" });
//     }

//     const incomingHash = hashToken(rawToken);

//     //* Look up the token in MongoDB
//     const storedToken = await RefreshToken.findOne({ tokenHash: incomingHash });
//     console.log("Stored Refresh Token:", storedToken);
//     if (!storedToken) {
//       res.clearCookie("refreshToken", getRefreshCookieOptions());
//       return res.status(401).json({ error: "Invalid refresh token" });
//     }

//     // --- REUSE DETECTION ---
//     // If this token was ALREADY revoked, either an attacker stole an old token
//     // or the legitimate user replayed a compromised token.
//     // Nuke the entire token family immediately!
//     if (storedToken.isRevoked) {
//       const familyTokens = await RefreshToken.find({
//         familyId: storedToken.familyId,
//       }).select("tokenHash");

//       await RefreshToken.updateMany(
//         { familyId: storedToken.familyId },
//         { isRevoked: true },
//       );
//       //* Remove all tokens in this family from Redis
//       const redisKeys = familyTokens.map((t) => `rt:${t.tokenHash}`);
//       if (redisKeys.length > 0) {
//         await redisClient.del(...redisKeys);
//       }
//       res.clearCookie("refreshToken", getRefreshCookieOptions());
//       //* Audit Logging
//       await logAuditEvent({
//         userId: storedToken.userId,
//         event: "REUSE_DETECTED",
//         req,
//         metadata: { familyId: storedToken.familyId },
//       });
//       return res
//         .status(401)
//         .json({ error: "Session compromised. Please log in again." });
//     }

//     //* Check expiration
//     if (storedToken.expiresAt < new Date()) {
//       await redisClient.del(`rt:${incomingHash}`);
//       res.clearCookie("refreshToken", getRefreshCookieOptions());
//       return res.status(401).json({ error: "Refresh Token expired" });
//     }

//     const user = await User.findOne({
//       _id: storedToken.userId,
//       isDeleted: false,
//     });
//     if (!user) {
//       return res.status(401).json({ error: "User no longer exists" });
//     }

//     //* Rotate Token
//     //* 1. Mark old token as revoked (keep it in MongoDB for reuse detection)
//     storedToken.isRevoked = true;
//     await storedToken.save();
//     await redisClient.del(`rt:{incomingHash}`);

//     //* 2. Issue new Refresh Token in the same familyId
//     const newRefreshToken = generateRefreshToken();
//     const newTokenHash = hashToken(newRefreshToken);
//     const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

//     await RefreshToken.create({
//       userId: user._id,
//       tokenHash: newTokenHash,
//       familyId: storedToken.familyId,
//       userAgent: req.headers["user-agent"] || "unknown",
//       ipAddress: req.ip || "unknown",
//       expiresAt,
//     });

//     await redisClient.set(
//       `rt:${newTokenHash}`,
//       JSON.stringify({
//         userId: user._id.toString(),
//         familyId: storedToken.familyId,
//       }),
//       "EX",
//       REFRESH_TTL_SECONDS,
//     );

//     //* 3. Issue a fresh Access Token
//     const newAccessToken = signAccessToken(user);

//     res.cookie("refreshToken", newRefreshToken, getRefreshCookieOptions());
//     return res.status(200).json({ accessToken: newAccessToken });
//   } catch (error) {
//     console.error("Refresh error:", error);
//     return res.status(500).json({ error: "Internal server error" });
//   }
// };

export const logout = async (req, res) => {
  try {
    const rawToken = req.cookies?.refreshToken;
    if (rawToken) {
      const tokenHash = hashToken(rawToken);
      const storedToken = await RefreshToken.findOne({ tokenHash });

      if (storedToken) {
        //* Revoke the entire device session family
        const familyTokens = await RefreshToken.find({
          familyId: storedToken.familyId,
        }).select("tokenHash");

        await RefreshToken.updateMany(
          { familyId: storedToken.familyId },
          { isRevoked: true },
        );

        const rediskeys = familyTokens.map((t) => `rt:${t.tokenHash}`);
        if (rediskeys.length > 0) {
          await redisClient.del(...rediskeys);
        }
        //* Logging audits
        await logAuditEvent({
          userId: storedToken?.userId || null,
          event: "LOGOUT",
          req,
        });
      }
    }

    res.clearCookie("refreshToken", getRefreshCookieOptions());

    return res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    console.error("Logout error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const getMe = async (req, res) => {
  const user = await User.findById(req.user.id).select(
    "email role isEmailVerified createdAt",
  );
  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }
  return res.status(200).json({ user });
};

export const verifyEmail = async (req, res) => {
  try {
    const parsed = verifyEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid verification token" });
    }

    const tokenHash = hashToken(parsed.data.token);

    //* Find and automatically delete the token so it can never be reused
    const record = await VerificationToken.findOneAndDelete({
      tokenHash,
      type: "EMAIL_VERIFICATION",
      expiresAt: { $gt: new Date() },
    });

    if (!record) {
      return res
        .status(400)
        .json({ error: "Verification link is invalid or expired" });
    }

    await User.findByIdAndUpdate(record.userId, { isEmailVerified: true });
    await logAuditEvent({
      userId: record.userId,
      event: "EMAIL_VERIFIED",
      req,
    });

    return res.status(200).json({ message: "Email verified successfully" });
  } catch (error) {
    console.error("Verify email error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const resendVerification = async (req, res) => {
  try {
    const parsed = emailOnlySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Valid email is required" });
    }
    const { email } = parsed.data;
    const user = await User.findOne({ email, isDeleted: false });

    //* Generic response prevents leaking whether the email exists or is already verified
    if (user && !user.isEmailVerified) {
      const rawToken = await issueVerificationToken(
        user._id,
        "EMAIL_VERIFICATION",
        60 * 24, //24 hrs
      );
      const { clientUrl: CLIENT_URL } = getAuthConfig();

      await sendEmail({
        to: email,
        subject: "Verify your email",
        text: `Verify your account here:\n${CLIENT_URL}/verify-email?token=${rawToken}`,
      });
    }

    return res.status(200).json({
      message:
        "If an unverified account exists for this email, a new verification link has been sent.",
    });
  } catch (error) {
    console.error("Resend Verification error: ", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const parsed = emailOnlySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Valid email is required" });
    }

    const { email } = parsed.data;
    const user = await User.findOne({ email, isDeleted: false });

    if (user) {
      //* short 15-min TTL for password reset links
      const rawToken = await issueVerificationToken(
        user._id,
        "PASSWORD_RESET",
        15,
      );
      const { clientUrl: CLIENT_URL } = getAuthConfig();

      const resetUrl = `${CLIENT_URL}/reset-password?token=${rawToken}`;
      const emailContent = passwordResetEmailTemplate(resetUrl);

      await sendEmail({
        to: email,
        ...emailContent,
      });

      await logAuditEvent({
        userId: user._id,
        event: "PASSWORD_RESET_REQUESTED",
        req,
      });
    }

    return res.status(200).json({
      message:
        "If an account exists for this email, a password reset link has been sent.",
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Validation failed",
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { token, newPassword } = parsed.data;
    const tokenHash = hashToken(token);

    //* Automatically find & delete the single-use reset token
    const record = await VerificationToken.findOneAndDelete({
      tokenHash,
      type: "PASSWORD_RESET",
      expiresAt: { $gt: new Date() },
    });

    if (!record) {
      return res
        .status(400)
        .json({ error: "Password reset link is invalid or expired" });
    }

    //* Update password hash with Argon2id
    const newHash = await hashPassword(newPassword);
    await User.findByIdAndUpdate(record.userId, { passwordHash: newHash });

    //* Security critical: kick out all existing sessions on every device
    await revokeAllUserSessions(record.userId);

    res.clearCookie("refreshToken", getRefreshCookieOptions());

    await logAuditEvent({
      userId: record.userId,
      event: "PASSWORD_RESET_COMPLETED",
      req,
    });
    return res.status(200).json({
      message:
        "Password reset successful. Please log in again with your new password.",
    });
  } catch (error) {
    console.error("Reset Password error: ", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const logoutAll = async (req, res) => {
  try {
    await revokeAllUserSessions(req.user.id);
    res.clearCookie("refreshToken", getRefreshCookieOptions());

    await logAuditEvent({
      userId: req.user.id,
      event: "LOGOUT_ALL",
      req,
    });
    return res.status(200).json({
      message: "Logged out from all devices successfully",
    });
  } catch (error) {
    console.error("Logout all error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

/**
// * POST /api/auth/refresh
// * Rotates the opaque Refresh Token with:
// *   1. A 10-second Redis grace window for concurrent browser tabs
// *   2. Strict reuse detection after the grace window (nukes the entire familyId)
 */

export const refresh = async (req, res) => {
  try {
    const rawRefreshToken = req.cookies?.refreshToken;
    if (!rawRefreshToken) {
      return res.status(401).json({ error: "Refresh Token missing" });
    }

    const tokenHash = hashToken(rawRefreshToken);

    //* 1. check 10-second Redis grace window first (handles concurrent tabs/reqs)
    const gracePayloadRaw = await redisClient.get(`rt:grace:${tokenHash}`);
    if (gracePayloadRaw) {
      const grace = JSON.parse(gracePayloadRaw);
      res.cookie(
        "refreshToken",
        grace.rawRefreshToken,
        getRefreshCookieOptions(),
      );
      return res.status(200).json({ accessToken: grace.accessToken });
    }

    //* 2.Normal DB lookup
    const storedToken = await RefreshToken.findOne({ tokenHash });
    if (!storedToken) {
      res.clearCookie("refreshToken", getRefreshCookieOptions());
      return res.status(401).json({ error: "Invalid refresh token" });
    }

    //* 3. Reuse detection (outside the grace window-> real replay attack)
    if (storedToken.isRevoked) {
      const familyTokens = await RefreshToken.find({
        familyId: storedToken.familyId,
      }).select("tokenHash");

      await RefreshToken.updateMany(
        { familyId: storedToken.familyId },
        { isRevoked: true },
      );

      if (familyTokens.length > 0) {
        const redisKeys = familyTokens.map((t) => `rt:${t.tokenHash}`);
        await redisClient.del(...redisKeys);
      }

      await logAuditEvent({
        userId: storedToken.userId,
        event: "REUSE_DETECTED",
        req,
        metadata: { familyId: storedToken.familyId },
      });

      res.clearCookie("refreshToken", getRefreshCookieOptions());
      return res.status(401).json({
        error: "Session compromised. Please log in again",
      });
    }

    //* 4. Expiratin check
    if (storedToken.expiresAt < new Date()) {
      res.clearCookie("refreshToken", getRefreshCookieOptions());
      return res.status(401).json({ error: "Refresh Token expired" });
    }

    const user = await User.findOne({
      _id: storedToken.userId,
      isDeleted: false,
    });

    if (!user) {
      res.clearCookie("refreshToken", getRefreshCookieOptions());
      return res.status(401).json({ error: "User not found" });
    }

    //* 5. Rotate token atomically (mark old revoked, delete old Redis key)
    storedToken.isRevoked = true;
    await storedToken.save();
    await redisClient.del(`rt:${tokenHash}`);

    const newRawRefreshToken = generateRefreshToken();
    const newTokenHash = hashToken(newRawRefreshToken);
    const REFRESH_TTL_SECONDS =
      Number(getAuthConfig().refreshTokenTtlDays || 7) * 24 * 60 * 60;
    const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

    await RefreshToken.create({
      userId: user._id,
      tokenHash: newTokenHash,
      familyId: storedToken.familyId,
      userAgent: req.headers["user-agent"] || "unknown",
      ipAddress: req.ip || "unknown",
      expiresAt,
    });

    await redisClient.set(
      `rt:${newTokenHash}`,
      JSON.stringify({
        userId: user._id.toString(),
        familyId: storedToken.familyId,
      }),
      "EX",
      REFRESH_TTL_SECONDS,
    );

    const newAccessToken = signAccessToken(user);

    //* 6.store replacement in a 10-sec grace cache for concurrent tabs
    await redisClient.set(
      `rt:grace:${tokenHash}`,
      JSON.stringify({
        accessToken: newAccessToken,
        rawRefreshToken: newRawRefreshToken,
      }),
      "EX",
      10,
    );
    res.cookie("refreshToken", newRawRefreshToken, getRefreshCookieOptions());
    return res.status(200).json({ accessToken: newAccessToken });
  } catch (error) {
    console.error("Refresh token error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};
