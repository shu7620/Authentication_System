import { Router } from "express";
import { startOAuth, oauthCallback } from "../controllers/oauth.controller.js";

const router = Router();

//* GET /api/auth/oauth/google or /api/auth/oauth/github
router.get("/:provider", startOAuth);
router.get("/:provider/callback", oauthCallback);

export default router;
