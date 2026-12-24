import { verifyAccessToken } from "../utils/tokens.js";
import { redisClient } from "../config/redis.js";
import { User } from "../models/User.js";

export const requireAuth = async (req, res, next) => {
  try {
    //* 1. Extract Bearer token from Authorization header
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authentication Required" });
    }

    const token = authHeader.split(" ")[1];

    //* 2. Verify JWT signature and expiration
    const payload = verifyAccessToken(token);
    const userId = payload.sub;

    //* 3. Check cached tokenVersion in Redis first (ultra-fast, avoids hitting MongoDB on every request)
    let cachedVersion = await redisClient.get(`user:tv:${userId}`);

    
    if (cachedVersion === null) {
      //* cache miss: fetch from mongodb and warm the cache for 5 minutes
      const user = await User.findOne({ _id: userId, isDeleted: false })
        .select("tokenVersion")
        .lean();

      if (!user) {
        return res.status(401).json({ error: "Invalid session" });
      }

      cachedVersion = String(user.tokenVersion??0);
      await redisClient.set(`user:tv:${userId}`, cachedVersion, "EX", 300);
    }
    // console.log({ cachedVersion, payloadTv: payload.tv, userId });
    //* 4. Reject if the token was issued before a password reset or "logout everywhere"
    if (Number(cachedVersion) !== payload.tv) {
      return res.status(401).json({ error: "Session has been revoked" });
    }

    //* 5. Attach safe user context to req for downstream controllers
    req.user = {
      id: userId,
      role: payload.role,
    };

    next();
  } catch (error) {
    //* Keep error generic so attackers can't distinguish expired vs tampered tokens
    
    return res.status(401).json({ error: "Invalid or expired token" });
  }
};
