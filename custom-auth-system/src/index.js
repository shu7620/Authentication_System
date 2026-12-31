import { Router } from "express";
import { setAuthConfig } from "./core/config.js";
import { connectDB } from "./config/db.js";
import authRoutes from "./routes/auth.routes.js";
import { requireAuth } from "./middleware/auth.middleware.js";
import { requireRole } from "./middleware/role.middleware.js";
import { logAuditEvent } from "./utils/auditLogger.js";

/**
 * Initialize the authentication engine and return an Express router + middleware.
 */
export const createAuth = (config = {}) => {
  const resolved = setAuthConfig(config);

  if (!resolved.jwtSecret) {
    throw new Error("createAuth: jwtSecret is required");
  }

  const router = Router();
  router.use(authRoutes);

  return {
    router,
    connectDB,
    requireAuth,
    requireRole,
    logAuditEvent,
  };
};

// Also export middleware directly for standalone use
export { requireAuth, requireRole, logAuditEvent };