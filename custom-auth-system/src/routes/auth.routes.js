import { Router } from "express";
import {
  register,
  login,
  logout,
  getMe,
  refresh,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/refresh", refresh);
router.post("/logout", logout);

//* Protected route
router.get("/me", requireAuth, getMe);
export default router;
