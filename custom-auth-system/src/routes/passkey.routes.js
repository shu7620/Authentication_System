import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { loginLimiter } from "../middleware/rateLimit.middleware.js";
import {
  getRegistrationOptions,
  verifyLogin,
  verifyRegistration,
  getLoginOptions,
  listPasskeys,
  deletePasskey,
} from "../controllers/passkey.controller.js";

const router = Router();

//* Registration and management(must be logged in)
router.post("/register/options", requireAuth, getRegistrationOptions);
router.post("/register/verify", requireAuth, verifyRegistration);
router.get("/", requireAuth, listPasskeys);
router.delete("/:id", requireAuth, deletePasskey);

//* Passwordless login(public, rate-limited)
router.post("/login/options", loginLimiter, getLoginOptions);
router.post("/login/verify", loginLimiter, verifyLogin);

export default router;
