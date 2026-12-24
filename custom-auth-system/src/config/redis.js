import Redis from "ioredis";
import dotenv from "dotenv";

dotenv.config();

export const redisClient = new Redis(process.env.REDIS_URL, {
  maxRetriesPerRequest: 3, //* Fail fast if redis is completely down
  //* Explicitly enable TLS options only if using a rediss:// URL (Upstash)
  ...(process.env.REDIS_URL?.startsWith("rediss://") && {
    tls: { rejectUnauthorized: true },
  }),
  retryStrategy(times) {
    //Exponential-ish backoff capped at 2 seconds
    return Math.min(times * 100, 2000);
  },
});

redisClient.on("connect", () => {
  console.log("Redis Connected Successfully!");
});
redisClient.on("error", (err) => {
  console.log("Redis Connection Error: ", err.message);
});
