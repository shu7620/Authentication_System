import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";
import {
  listUsers,
  getLockedAccounts,
  getSecurityAlerts,
  unlockAccount,
  forceRevokeUserSessions,
} from "../controllers/admin.controller.js";

const router = Router();

//* Every route in this route requires a valid jwt and the "admin" role

router.use(requireAuth, requireRole("admin"));

router.get("/users", listUsers);
router.get("/alerts", getSecurityAlerts);
router.get("/locked-accounts", getLockedAccounts);
router.delete("/locked-accounts", unlockAccount);
router.post("/users/:userId/revoke-sessions", forceRevokeUserSessions);

export default router;
