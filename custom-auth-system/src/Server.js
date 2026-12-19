import "dotenv/config";
import express from "express";
import { connectDB } from "./config/db.js";
import { redisClient } from "./config/redis.js";
import authRoutes from "./routes/auth.routes.js";
import cookieParser from "cookie-parser";

const app = express();
const PORT = process.env.PORT || 5000;

app.use(express.json()); //* Parse incoming JSON payloads
app.use(cookieParser())//* add this so req.cookies works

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
