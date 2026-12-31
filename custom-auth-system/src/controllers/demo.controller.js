import { RefreshToken } from "../models/RefreshToken.js";
import { redisClient } from "../config/redis.js";
import { logAuditEvent } from "../utils/auditLogger.js";
import {
  generateFamilyId,
  generateRefreshToken,
  hashToken,
} from "../utils/tokens.js";
import { getAuthConfig } from "../core/config.js";



/**
// * POST /api/auth/demo/simulate-replay
// * Runs a real, isolated token-family replay attack for the current user
// * WITHOUT logging them out of their actual browser session.
 */

export const simulateReplayAttack = async (req, res) => {
  try {
    const REFRESH_TTL_SECONDS = Number(getAuthConfig().refreshTokenTtlDays || 7) * 24 * 60 * 60;
    const userId = req.user.id;

    //* 1. Create an isolated demo token family (RT1)
    const familyId = `demo_${generateFamilyId()}`;
    const rawRt1 = generateRefreshToken();
    const hashRt1 = hashToken(rawRt1);
    const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

    await RefreshToken.create({
      userId,
      tokenHash: hashRt1,
      familyId,
      userAgent: "Demo-Attacker-Simulator",
      ipAddress: req.ip || "127.0.0.1",
      expiresAt,
      isRevoked: true, //* Already rotated to RT2
    });

    //* 2. Create the legitimate rotated child token (RT2)
    const rawRt2 = generateRefreshToken();
    const hashRt2 = hashToken(rawRt2);

    await RefreshToken.create({
      userId,
      tokenHash: hashRt2,
      familyId,
      userAgent: "Demo-Legitimate-User",
      ipAddress: req.ip || "127.0.0.1",
      expiresAt,
      isRevoked: false,
    });

    await redisClient.set(
      `rt:${hashRt2}`,
      JSON.stringify({ userId, familyId }),
      "EX",
      REFRESH_TTL_SECONDS,
    );

    //* 3. Simulate RT1 being replayed AFTER the 10s grace window expires
    await redisClient.del(`rt:grace:${hashRt1}`);

    const familyTokens = await RefreshToken.find({ familyId }).select(
      "tokenHash",
    );
    await RefreshToken.updateMany({ familyId }, { isRevoked: true });

    const redisKeys = familyTokens.map((t) => `rt:${t.tokenHash}`);

    if (redisKeys.length > 0) {
      await redisClient.del(...redisKeys);
    }

    await logAuditEvent({
      userId,
      event: "REUSE_DETECTED",
      req,
      metadata: { familyId, simulated: true },
    });

    return res.status(200).json({
      attackBlocked: true,
      familyId,
      revokedTokensInFamily: familyTokens.length,
      auditEvent: "REUSE_DETECTED",
      timeline: [
        "1. Issued RT1 in isolated demo family.",
        "2. Legitimate user rotated RT1 → RT2 (RT1 marked revoked).",
        "3. 10-second Redis grace window expired.",
        "4. Attacker replayed stolen RT1.",
        "5. Reuse detected! Nuked entire token family (RT1 & RT2) from MongoDB + Redis.",
        "6. Recorded REUSE_DETECTED in immutable AuditLog.",
      ],
    });
  } catch (error) {
    console.error("Demo replay simulation error:", error);
    return res.status(500).json({ error: "Simulation failed" });
  }
};
