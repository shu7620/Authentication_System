import crypto from "crypto";
import jwt from "jsonwebtoken";
import { getAuthConfig } from "../core/config.js";

/*
 * Generates a short-lived signed JWT Access Token.
 * Keep the payload minimal (NEVER include passwords, emails, or sensitive data).
 */
export const signAccessToken = (user) => {
  const { jwtSecret, accessTokenTtl } = getAuthConfig();
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      tv: user.tokenVersion ?? 0,
    },
    jwtSecret || process.env.JWT_ACCESS_SECRET,
    {
      expiresIn: accessTokenTtl || process.env.ACCESS_TOKEN_TTL || "15m",
      algorithm: "HS256",
    },
  );
};

/*
 * Verifies an Access Token and returns its decoded payload.
 * Throws if expired, tampered with, or signed with a different algorithm.
 */
export const verifyAccessToken = (token) => {
  const { jwtSecret } = getAuthConfig();
  return jwt.verify(token, jwtSecret || process.env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"],
  });
};

/*
 * Generates a cryptographically strong opaque Refresh Token (256 bits of entropy).
 */
export const generateRefreshToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

/*
 * Generates a unique family ID to group rotated refresh tokens for a single device/session.
 */
export const generateFamilyId = () => {
  return crypto.randomUUID();
};

/*
 * SHA-256 hashes a raw refresh token before storing it in MongoDB or Redis.
 * Fast hashing is safe here (unlike passwords) because refresh tokens have 256 bits of entropy.
 */

export const hashToken = (rawToken) => {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
};

/*
 * Returns the cookie configuration for the Refresh Token.
 */

export const getRefreshCookieOptions = () => {
  const { isProd, refreshTokenTtlDays } = getAuthConfig();
  const days = Number(
    refreshTokenTtlDays || process.env.REFRESH_TOKEN_TTL_DAYS || 7,
  );
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/api/auth",
    maxAge: days * 24 * 60 * 60 * 1000,
  };
};
