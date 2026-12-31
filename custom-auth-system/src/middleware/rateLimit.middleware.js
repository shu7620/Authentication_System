import {rateLimit} from "express-rate-limit";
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
// * Helper to create a Redis-backed rate limiter so counts persist
// * across restarts and work horizontally across multiple Node instances.
 */

const createLimiter = ({ prefix, windowMs, max, message }) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: false, //* Return RateLimit-* headers (RFC compliant)
    legacyHeaders: false, //* Disable deprecated X-RateLimit-* headers
    skip:  shouldSkipRateLimit,
    store: new RedisStore({
      //* ioredis uses .call() to execute raw Redis commands
      sendCommand: (...args) => redisClient.call(...args),
      prefix: `rl:${prefix}:`,
    }),
    message: { error: message },
  });

//* General auth endpoints: 60 requests per 15 minutes per IP
export const authGeneralLimiter = createLimiter({
  prefix: "general",
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: "Too many requests. Please try again later.",
});

//* Strict login limiter: 10 attempts per 15 minutes per IP
export const loginLimiter = createLimiter({
  prefix: "login",
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many login attempts. Please wait for 15minutes and try again.",
});

//* Email triggering endpoints: 5 requests per hour per IP(prevents email bombing)
export const emailActionLimiter = createLimiter({
  prefix: "email",
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: "Too many email requests. Please try again in an hour.",
});
