import { User } from "../models/User.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { registerSchema, loginSchema } from "../validators/auth.validator.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { redisClient } from "../config/redis.js";
import {
  signAccessToken,
  generateRefreshToken,
  generateFamilyId,
  getRefreshCookieOptions,
  hashToken,
} from "../utils/tokens.js";

const REFRESH_TTL_DAYS = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7);
const REFRESH_TTL_SECONDS = REFRESH_TTL_DAYS * 24 * 60 * 60;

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
    await User.create({
      email,
      passwordHash,
      // * role defaults to "user" from the Mongodb schema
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

    //* Explicitly include passwordhash because schema has select: false
    const user = await User.findOne({ email, isDeleted: false }).select(
      "+passwodHash",
    );

    if (!user) {
      //* Timing-attack defense: run a dummy hash verification so response time
      //* matches the branch where the user actually exists.
      await hashPassword(password);
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const isPasswordValid = await verifyPassword(user.passwordHash, password);
    if (!isPasswordValid) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    //* Issue Tokens
    const accessToken = signAccessToken(user);
    const rawrefreshToken = generateRefreshToken();
    const tokenHash = hashToken(rawrefreshToken);
    const familyId = generateFamilyId();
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
    res.cookie("refershToken", rawrefreshToken, getRefreshCookieOptions());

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

export const referesh = async (req, res) => {
  try {
    const rawToken = req.cookies?.refreshToken;
    if (!rawToken) {
      return res.status(401).json({ error: "Refresh token missing" });
    }

    const incomingHash = hashToken(rawToken);

    //* Look up the token in MongoDB
    const storedToken = await RefreshToken.findOne({ tokenHash: incomingHash });
    if (!storedToken) {
      res.clearCookie("refreshToken", getRefreshCookieOptions());
      return res.status(401).json({ error: "Invalid refresh token" });
    }

    // --- REUSE DETECTION ---
    // If this token was ALREADY revoked, either an attacker stole an old token
    // or the legitimate user replayed a compromised token.
    // Nuke the entire token family immediately!
    if (storedToken.isRevoked) {
      const familyTokens = await RefreshToken.find({
        familyId: storedToken.familyId,
      }).select("tokenHash");

      await RefreshToken.updateMany(
        { familyId: storedToken.familyId },
        { isRevoked: true },
      );
      //* Remove all tokens in this family from Redis
      const redisKeys = familyTokens.map((t) => `rt:${t.tokenHash}`);
      if (redisKeys.length > 0) {
        await redisClient.del(...redisKeys);
      }
      res.clearCookie("refreshToken", getRefreshCookieOptions());
      return res
        .status(401)
        .json({ error: "Session compromised. Please log in again." });
    }

    //* Check expiration
    if (storedToken.expiresAt < new Date()) {
      await redisClient.del(`rt:${incomingHash}`);
      res.clearCookie("refreshToken", getRefreshCookieOptions());
      return res.status(401).json({ error: "Refresh Token expired" });
    }

    const user = await User.findOne({
      _id: storedToken.userId,
      isDeleted: false,
    });
    if (!user) {
      return res.status(401).json({ error: "User no longer exists" });
    }

    //* Rotate Token
    //* 1. Mark old token as revoked (keep it in MongoDB for reuse detection)
    storedToken.isRevoked = true;
    await storedToken.save();
    await redisClient.del(`rt:{incomingHash}`);

    //* 2. Issue new Refresh Token in the same familyId
    const newRefreshToken = generateRefreshToken();
    const newTokenHash = hashToken(newRefreshToken);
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

    //* 3. Issue a fresh Access Token
    const newAccessToken = signAccessToken(user);

    res.cookie("refreshToken", newRefreshToken, getRefreshCookieOptions());
    return res.status(200).json({ accessToken: newAccessToken });
  } catch (error) {
    console.error("Refresh error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

export const logout = async (req, res) => {
  try {
    const rawToken = req.cookie?.refreshToken;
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
