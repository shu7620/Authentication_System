import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { simulateReplayAttack } from "../controllers/demo.controller.js";

const router = Router();

router.post("/simulate-replay", requireAuth, simulateReplayAttack);

export default router;