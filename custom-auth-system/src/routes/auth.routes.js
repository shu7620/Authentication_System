import { Router } from "express";
import {
  register,
  login,
  logout,
  getMe,
  refresh,
  verifyEmail,
  resendVerification,
  resetPassword,
  forgotPassword,
  logoutAll,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  authGeneralLimiter,
  loginLimiter,
  emailActionLimiter,
} from "../middleware/rateLimit.middleware.js";
import { verifyOrigin } from "../middleware/csrf.middleware.js";
import {
  setup2FA,
  enable2FA,
  verify2FALogin,
  getActivesessions,
  revokeSession,
  getMyAuditLogs,
} from "../controllers/advancedAuth.controller.js";
import { requireRole } from "../middleware/rbac.middleware.js";

const router = Router();

//* Apply general rate limit to all auth routes
router.use(authGeneralLimiter);

//* core Auth
router.post("/register", emailActionLimiter, register);
router.post("/login", loginLimiter, login);
router.post("/refresh", verifyOrigin, refresh);
router.post("/logout", verifyOrigin, logout);

//* Protected route
router.get("/me", requireAuth, getMe);

//* Lifecycle & recovery
router.post("/verify-email", verifyEmail);
router.post("/resend-verification", emailActionLimiter, resendVerification);
router.post("/forgot-password", emailActionLimiter, forgotPassword);
router.post("/reset-password", resetPassword);
router.post("/logout-all", requireAuth, logoutAll);

//* 2FA routes
router.post("/2fa/setup", requireAuth, setup2FA);
router.post("/2fa/enable", requireAuth, enable2FA);
router.post("/2fa/verify-login", loginLimiter, verify2FALogin);

//* Active session management
router.get("/sessions", requireAuth, getActivesessions);
router.delete("/sessions/:familyId", requireAuth, revokeSession);

//* Example RBAC-prtected admin route
router.get(
  "/admin/dashboard",
  requireAuth,
  requireRole("admin"),
  (req, res) => {
    res.status(200).json({ message: "Welcome, Admin!", userId: req.user.id });
  },
);

//* Protected route: user's own security timeline
router.get("/audit-logs", requireAuth, getMyAuditLogs);

export default router;
