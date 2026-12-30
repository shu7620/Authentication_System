import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import { connectDB } from "../src/config/db.js";
import { redisClient } from "../src/config/redis.js";
import { User } from "../src/models/User.js";
import { RefreshToken } from "../src/models/RefreshToken.js";
import { AuditLog } from "../src/models/AuditLog.js";

const TEST_EMAIL = `sec_test_${Date.now()}@example.com`;
const TEST_PASSWORD = "StrongPassword!123";

let userId;
let firstAccessToken;
let firstRefreshCookie;

/**
// * Helper: extracts the raw "refreshToken=..." cookie string from Set-Cookie headers.
 */

const extractRefreshCookie = (res) => {
  const cookies = res.headers["set-cookie"] || [];
  const rtCookie = cookies.find((c) => c.startsWith("refreshToken="));
  return rtCookie ? rtCookie.split(";")[0] : null;
};

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  process.env.DISABLE_RATE_LIMIT = "true";

  if (mongoose.connection.readyState !== 1) {
    await connectDB();
  }

  //* Register & mark email verified directly for deterministic testing
  await request(app)
    .post("/api/auth/register")
    .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

  const user = await User.findOneAndUpdate(
    { email: TEST_EMAIL },
    { isEmailVerified: true },
    { new: true },
  );
  userId = user._id;

  //* Log in to obtain initial Access JWT + Refresh Cookie(RT1)
  const loginRes = await request(app)
    .post("/api/auth/login")
    .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

  expect(loginRes.status).toBe(200);
  firstAccessToken = loginRes.body.accessToken;
  firstRefreshCookie = extractRefreshCookie(loginRes);
  expect(firstAccessToken).toBeTruthy();
  expect(firstRefreshCookie).toBeTruthy();
});

afterAll(async () => {
  //* clean up test records so your DB stays spotless
  if (userId) {
    await RefreshToken.deleteMany({ userId });
    await AuditLog.deleteMany({ userId });
    await User.deleteOne({ _id: userId });
    await redisClient.del(`user:tv:${userId}`);
  }

  await mongoose.connection.close();
  await redisClient.quit();
});

describe("Security Guarantees Integration Suite", () => {
  it("1. Enumeration defense: forgot-password returns identical status & message for existing vs non-existing emails", async () => {
    const existingRes = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: TEST_EMAIL });

    const missingRes = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "definitely_does_not_exist_999@example.com" });

    expect(existingRes.status).toBe(missingRes.status);
    expect(existingRes.body.message).toBe(missingRes.body.message);
  });

  it("2. Concurrent refresh requests within the grace window do NOT trigger false reuse detection", async () => {
    const [resA, resB] = await Promise.all([
      request(app).post("/api/auth/refresh").set("Cookie", firstRefreshCookie),
      request(app).post("/api/auth/refresh").set("Cookie", firstRefreshCookie),
    ]);

    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    expect(resA.body.accessToken).toBeTruthy();
    expect(resB.body.accessToken).toBeTruthy();

    //* Update cookie to the latest rotated token(RT2) for subsequent tests
    firstRefreshCookie =
      extractRefreshCookie(resA) || extractRefreshCookie(resB);
    firstAccessToken = resA.body.accessToken;
  });

  it("3. logout-all immediately invalidates an unexpired Access JWT via Redis tokenVersion", async () => {
    //* confirm the access JWT currently works
    const before = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${firstAccessToken}`)
      .set("Cookie", firstRefreshCookie);

    expect(before.status).toBe(200);

    //* Call logout-all
    const logoutAllRes = await request(app)
      .post("/api/auth/logout-all")
      .set("Authorization", `Bearer ${firstAccessToken}`)
      .set("Cookie", firstRefreshCookie);

    expect(logoutAllRes.status).toBe(200);

    //* The exact same(still unexpired!) Access JWT must now be rejected
    const after = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${firstAccessToken}`);
    expect(after.status).toBe(401);
  });

  it("4. Replaying a revoked refresh token outside the grace window nukes the entire familyId and logs REUSE_DETECTED", async () => {
    //* Fresh login to get a clean family(RT_A)
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });
    const rtA = extractRefreshCookie(loginRes);

    //* Rotate RT_A -> RT_B
    const rotateRes = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", rtA);
    expect(rotateRes.status).toBe(200);
    const rtB = extractRefreshCookie(rotateRes);

    //* Simulate grace window expiring by deleting the grace key in redis
    const rawRta = rtA.split("=")[1];
    const crypto = await import("crypto");
    const hashRta = crypto.createHash("sha256").update(rawRta).digest("hex");
    await redisClient.del(`rt:grace:${hashRta}`);

    //* Attacker replays old RT_A -> must return 401 and nuke the entire family
    const replayRes = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", rtA);
    expect(replayRes.status).toBe(401);

    //* Legitimate user tries RT_B -> must ALSO fail because familyId was nuked
    const victimRes = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", rtB);

    expect(victimRes.status).toBe(401);

    //* Verify REUSE_DETECTED was recorded in the immutable AuditLog
    const alert = await AuditLog.findOne({
      userId,
      event: "REUSE_DETECTED",
    });
    expect(alert).toBeTruthy();
  }, 15000);
});
