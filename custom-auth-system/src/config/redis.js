import Redis from "ioredis";
import { getAuthConfig } from "../core/config.js";

let _redisClient = null;

export const initRedis = (url) => {
  const redisUrl = url || getAuthConfig().redisUrl;
  _redisClient = new Redis(redisUrl, {
    maxRetriesPerRequest: 3,
    ...(redisUrl?.startsWith("rediss://") && {
      tls: { rejectUnauthorized: true },
    }),
    retryStrategy(times) {
      return Math.min(times * 100, 2000);
    },
  });

  _redisClient.on("connect", () => {
    console.log("Redis Connected Successfully!");
  });
  _redisClient.on("error", (err) => {
    console.log("Redis Connection Error: ", err.message);
  });

  return _redisClient;
};

export const getRedisClient = () => {
  if (!_redisClient) {
    return initRedis();
  }
  return _redisClient;
};

// Keep backwards compatibility if you don't want to rename `redisClient` in every file right away:
export const redisClient = new Proxy(
  {},
  {
    get(_, prop) {
      const client = getRedisClient();
      const value = client[prop];
      return typeof value === "function" ? value.bind(client) : value;
    },
  },
);