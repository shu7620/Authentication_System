// src/app.js
import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import cors from "cors";
import { redisClient } from "./config/redis.js";
import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import passkeyRoutes from "./routes/passkey.routes.js";
import oauthRoutes from "./routes/oauth.routes.js";
import demoRoutes from "./routes/demo.routes.js";

const app = express();

app.set("trust proxy", 1);
app.use(helmet());

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  }),
);

app.use(express.json({ limit: "10kb" }));
app.use(cookieParser());

app.use("/api/auth", authRoutes);

//* Admin security panel
app.use("/api/admin", adminRoutes);

app.use("/api/auth/passkey", passkeyRoutes);

app.use("/api/auth/oauth", oauthRoutes);

app.use("/api/auth/demo", demoRoutes);

app.get("/health", async (req, res) => {
  const redisPing = await redisClient.ping().catch(() => "FAILED");
  res.status(200).json({
    status: "ok",
    redis: redisPing === "PONG" ? "connected" : "disconnected",
  });
});

export default app;
