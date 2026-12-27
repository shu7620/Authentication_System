import crypto from "crypto";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";

dotenv.config();

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
const ACCESS_TTL = process.env.ACCESS_TOKEN_TTL || "15m";
const REFRESH_TTL_DAYS = Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7);

/*
 * Generates a short-lived signed JWT Access Token.
 * Keep the payload minimal (NEVER include passwords, emails, or sensitive data).
 */
export const signAccessToken = (user) => {
  return jwt.sign(
    {
      sub: user._id.toString(), //* Standard JWT claim for Subject (User ID)
      role: user.role,
      tv: user.tokenVersion ?? 0, //* Token Version: lets us invalidate all old JWTs on logout-all/password reset
    },
    ACCESS_SECRET,
    {
      expiresIn: ACCESS_TTL,
      algorithm: "HS256",
    },
  );
};

/*
 * Verifies an Access Token and returns its decoded payload.
 * Throws if expired, tampered with, or signed with a different algorithm.
 */
export const verifyAccessToken = (token) => {
  return jwt.verify(token, ACCESS_SECRET, {
    algorithms: ["HS256"], //* Explicitly pin algorithm to prevent "none" algorithm attacks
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
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true, //* Blocks JavaScript (document.cookie) from reading it -> stops XSS theft
    secure: isProd, //* Only send over HTTPS in production (false on http://localhost)
    sameSite: isProd ? "none" : "lax", //* Protects against most CSRF attacks while allowing top-level navigation
    path: "/api/auth", //* Restricts browser from sending this cookie to non-auth routes
    maxAge: REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
};
