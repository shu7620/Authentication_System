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

export default router;
