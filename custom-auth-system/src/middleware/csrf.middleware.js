import { getAuthConfig } from "../core/config.js";

/**
// * Validates the Origin header on cookie-authenticated state-changing routes.
// * Note: Tools like Postman/curl omit the Origin header; we only reject
// * requests that explicitly send an *untrusted* Origin.
 */

export const verifyOrigin = (req, res, next) => {
  const { clientUrl } = getAuthConfig();
  const allowedOrigins = (
    process.env.ALLOWED_ORIGINS ||
    clientUrl ||
    "http://localhost:5173"
  )
    .split(",")
    .map((o) => o.trim());
  const origin = req.headers.origin;

  if (origin && !allowedOrigins.includes(origin)) {
    return res.status(403).json({ error: "CSRF protection: Untrusted origin" });
  }
  next();
};
