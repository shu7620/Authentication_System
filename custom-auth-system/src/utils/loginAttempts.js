import { redisClient } from "../config/redis.js";

const MAX_ATTEMPTS = 5;
const LOCK_DURATION_SECONDS = 15 * 60; //* 15 minutes

const getAttemptKey = (email, ip) => `login_fail:${email}:${ip}`;

export const isLoginLocked = async (email, ip) => {
  const attempts = await redisClient.get(getAttemptKey(email, ip));
  return Number(attempts) >= MAX_ATTEMPTS;
};

export const recordFailedLogin = async (email, ip) => {
  const key = getAttemptKey(email, ip);
  const attempts = await redisClient.incr(key);

  //* set TTL on the first faliure so the counter auto-expires
  if (attempts === 1) {
    await redisClient.expire(key, LOCK_DURATION_SECONDS);
  }

  return attempts;
};

export const clearFailedLogins = async (email, ip) => {
  await redisClient.del(getAttemptKey(email, ip));
};
