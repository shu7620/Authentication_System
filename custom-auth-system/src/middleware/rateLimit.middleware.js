import { rateLimit } from "express-rate-limit";
import RedisStore from "rate-limit-redis";
import { redisClient } from "../config/redis.js";
import { getAuthConfig } from "../core/config.js";

/**
// * Safe dev/test bypass for rate limiters.
// * Strictly ignored in production even if DISABLE_RATE_LIMIT is accidentally set.
 */
const shouldSkipRateLimit = () => {
  const { isProd } = getAuthConfig();
  return !isProd && process.env.DISABLE_RATE_LIMIT === "true";
};

/**
// * Lazy-initialized Redis-backed rate limiter.
// * Defers creating RedisStore (and calling Redis) until the first request,
// * ensuring createAuth() / setAuthConfig() has already run.
 */
const createLimiter = ({ prefix, windowMs, max, message }) => {
  let limiter = null;

  return (req, res, next) => {
    if (!limiter) {
      limiter = rateLimit({
        windowMs,
        max,
        standardHeaders: false, // Return RateLimit-* headers (RFC compliant)
        legacyHeaders: false, // Disable deprecated X-RateLimit-* headers
        skip: shouldSkipRateLimit,
        store: new RedisStore({
          // ioredis uses .call() to execute raw Redis commands
          sendCommand: (...args) => redisClient.call(...args),
          prefix: `rl:${prefix}:`,
        }),
        message: { error: message },
      });
    }

    return limiter(req, res, next);
  };
};

// General auth endpoints: 60 requests per 15 minutes per IP
export const authGeneralLimiter = createLimiter({
  prefix: "general",
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: "Too many requests. Please try again later.",
});

// Strict login limiter: 10 attempts per 15 minutes per IP
export const loginLimiter = createLimiter({
  prefix: "login",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many login attempts. Please wait for 15 minutes and try again.",
});

// Email triggering endpoints: 5 requests per hour per IP (prevents email bombing)
export const emailActionLimiter = createLimiter({
  prefix: "email",
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: "Too many email requests. Please try again in an hour.",
});