import "dotenv/config";
import express from "express";
import { connectDB } from "./config/db.js";
import { redisClient } from "./config/redis.js";
import authRoutes from "./routes/auth.routes.js";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import cors from "cors";

const app = express();
const PORT = process.env.PORT || 5000;

//* Needed when deployed behind a reverse proxy (Render, Nginx, etc.)
//* so req.ip reflects the real client IP for rate limiting.
app.set("trust proxy", 1);

//* 1. Security HTTP headers
app.use(helmet());

//* 2. Strict CORS configuration allowing credentials (cookies) only from trusted origins
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "https://localhost:5173")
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
    credentials: true,//* Required for HttpOnly refreshToken cookies
  }),
);

//* 3. Cap JSON body size to defend against large-payload DoS attacks
app.use(express.json({limit:"10kb"})); //* Parse incoming JSON payloads
app.use(cookieParser()); //* add this so req.cookies works

// * Mount authentication routes
app.use("/api/auth", authRoutes);

// Basic health check endpoint to verify Express, MongoDB, and Redis are alive
app.get("/health", async (req, res) => {
  const redisPing = await redisClient.ping().catch(() => "FAILED");
  res.status(200).json({
    status: "OK",
    redis: redisPing === "PONG" ? "connected" : "disconnected",
  });
});

const startServer = async () => {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`Auth server running on http://localhost:${PORT}`);
  });
};

startServer();
