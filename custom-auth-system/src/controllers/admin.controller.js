import { User } from "../models/User.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { AuditLog } from "../models/AuditLog.js";
import { redisClient } from "../config/redis.js";
import { logAuditEvent } from "../utils/auditLogger.js";

/**
// * GET /api/admin/users
// * Lists all users with their active (non-revoked, non-expired) session count.
 */

export const listUsers = async (req, res) => {
  try {
    const users = await User.find({ isDeleted: false })
      .select(
        "email role isEmailVerified twoFactorEnabled tokenVersion createdAt",
      )
      .sort({ createdAt: -1 })
      .lean();

    //* Aggregate active session counts per userId in one fast MongoDB query
    const sessionCounts = await RefreshToken.aggregate([
      {
        $match: {
          isRevoked: false,
          expiresAt: { $gt: new Date() },
        },
      },
      {
        $group: {
          _id: "$userId",
          activeSessions: { $sum: 1 },
        },
      },
    ]);

    const countMap = new Map(
      sessionCounts.map((item) => [item._id.toString(), item.activeSessions]),
    );

    const enrichedUsers = users.map((u) => ({
      ...u,
      activeSessions: countMap.get(u._id.toString()) || 0,
    }));

    return res.status(200).json({ users: enrichedUsers });
  } catch (error) {
    console.error("Admin listUsers error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

/**
// * GET /api/admin/alerts
// * Returns recent high-severity security events across the entire platform.
 */

export const getSecurityAlerts = async (req, res) => {
  try {
    const alerts = await AuditLog.find({
      event: {
        $in: [
          "REUSE_DETECTED",
          "LOGIN_LOCKED",
          "2FA_LOGIN_FAILED",
          "ADMIN_FORCE_REVOKE",
        ],
      },
    })
      .populate("userId", "email role")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({ alerts });
  } catch (error) {
    console.error("Admin getSecurityAlerts error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

/**
 //* GET /api/admin/locked-accounts
 //* Scans Redis for login_fail:* keys to show accounts currently throttled or locked.
 //* Uses SCAN (non-blocking) instead of KEYS (which blocks Redis under load).
 */
export const getLockedAccounts = async (req, res) => {
  try {
    const locked = [];
    let cursor = "0";

    do {
      const [nextCursor, keys] = await redisClient.scan(
        cursor,
        "MATCH",
        "login_fail:*",
        "COUNT",
        100,
      );
      cursor = nextCursor;

      for (const key of keys) {
        const attempts = Number(await redisClient.get(key));
        const ttl = await redisClient.ttl(key);

        //* key format: login_fail<email>:<ip>
        const parts = key.split(":");
        const email = parts[1] || "unknown";
        const ip = parts.slice(2).join(":") || "unknown";

        if (attempts >= 5) {
          locked.push({ key, email, ip, attempts, ttlSeconds: ttl });
        }
      }
    } while (cursor !== "0");

    return res.status(200).json({ lockedAccounts: locked });
  } catch (error) {
    console.error("Admin getLockedAccounts error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

/**
// * DELETE /api/admin/locked-accounts
// * Clears a specific login_fail:<email>:<ip> lock from Redis.
 */
export const unlockAccount = async (req, res) => {
  try {
    const { key } = req.body;
    if (!key || !key.startsWith("login_fail:")) {
      return res.status(400).json({ error: "Invalid lock key" });
    }
    await redisClient.del(key);
    return res.status(200).json({
      message: "Account lock cleared successfully.",
    });
  } catch (error) {
    console.error("Admin unlockAccount error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};

/**
// * POST /api/admin/users/:userId/revoke-sessions
// * Force-revokes EVERY active session for a target user:
// *   1. Bumps user.tokenVersion (kills unexpired Access JWTs immediately via Redis)
// *   2. Marks all RefreshTokens revoked in MongoDB & deletes them from Redis
// *   3. Logs ADMIN_FORCE_REVOKE to the immutable AuditLog
 */

export const forceRevokeUserSessions = async (req, res) => {
  try {
    const { userId } = req.params;

    const updatedUser = await User.findOneAndUpdate(
      { _id: userId, isDeleted: false },
      { $inc: { tokenVersion: 1 } },
      { new: true },
    ).select("email tokenVersion");

    if (!updatedUser) {
      return res.status(404).json({ error: "User not found" });
    }

    //* Immediately sync Redis tokenVersion cache so old Access JWTs fail requireAuth
    await redisClient.set(
      `user:tv:${userId}`,
      String(updatedUser.tokenVersion),
      "EX",
      300,
    );

    const activeTokens = await RefreshToken.find({
      userId,
      isRevoked: false,
    }).select("tokenHash");

    if (activeTokens.length > 0) {
      await RefreshToken.updateMany(
        { userId, isRevoked: false },
        { isRevoked: true },
      );

      const redisKeys = activeTokens.map((t) => `rt:${t.tokenHash}`);
      await redisClient.del(...redisKeys);
    }

    await logAuditEvent({
      userId: updatedUser._id,
      event: "ADMIN_FORCE_REVOKE",
      req,
      metadata: {
        revokedByAdminId: req.user.id,
        revokedTokensCount: activeTokens.length,
      },
    });

    return res.status(200).json({
      message: `Revoked ${activeTokens.length} active session(s) for ${updatedUser.email}`,
    });
  } catch (error) {
    console.error("Admin forceRevokeUserSessions error:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
};
