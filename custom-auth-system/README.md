<div align="center">

# Custom Production-Grade Authentication System

**A full-stack, security-first authentication engine built from scratch using Node.js, Express, MongoDB, Redis (Upstash), and React—documented phase by phase and packaged as a Docker image, npm library, and CLI scaffolder.**

[![Node.js](https://img.shields.io/badge/Node.js-24.x-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5.x-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Redis](https://img.shields.io/badge/Redis-Upstash-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://upstash.com/)
[![React](https://img.shields.io/badge/React-Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Docker](https://img.shields.io/badge/Docker-Hub-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![npm](https://img.shields.io/badge/npm-Package-CB3837?style=for-the-badge&logo=npm&logoColor=white)](https://www.npmjs.com/)

</div>

---

## Phase-by-Phase Engineering Roadmap

### Phase 1: Core Architecture & Data Modeling
- Designed MongoDB/Mongoose schemas for `User`, `RefreshToken`, and `VerificationToken` (along with later additions `OAuthAccount`, `Passkey`, and `AuditLog`).
- Enforced unique normalized emails, soft-deletes (`isDeleted`), and audit timestamps.
- Established modular separation across `config/`, `models/`, `controllers/`, `middleware/`, `routes/`, `utils/`, and `validators/`.

### Phase 2: Secure Registration & Password Storage
- Implemented **Argon2id** hashing (`64 MB` memory cost, `timeCost: 3`, `parallelism: 1`) for GPU/ASIC resistance without bcrypt's 72-byte truncation limit.
- Added strict input validation with **Zod** schemas and timing-attack / user-enumeration defenses (identical generic responses and dummy Argon2id hashing on unknown emails).

### Phase 3: Login & Session Management
- Built constant-time password verification and a **dual-token architecture**: short-lived stateless Access JWT (`HS256`, stored in-memory on the client) paired with opaque CSPRNG Refresh Tokens (`HttpOnly`, `Secure`, `SameSite=None` in production).
- Stored SHA-256 hashed refresh tokens in MongoDB and Redis with **token-family rotation (`familyId`)**, reuse detection, and a **10-second Redis grace window** (`rt:grace:<hash>`) to handle concurrent browser tabs.

### Phase 4: Account Lifecycle & Recovery
- Integrated transactional HTML emails via **Brevo HTTP API** for email verification and password reset links.
- Implemented single-use, hashed, time-limited verification and reset tokens—automatically revoking all active sessions and bumping Redis-cached `tokenVersion` on password reset.
- Added both single-device `logout` and global `logout-all` workflows.

### Phase 5: Attack Surface Hardening
- Configured **Redis-backed rate limiting** (`express-rate-limit` + `rate-limit-redis`) with `authGeneralLimiter`, `loginLimiter`, and `emailActionLimiter`, plus a safe non-production dev bypass.
- Added per-account failed-login lockout tracking (`login_fail:<email>:<ip>`), CSRF `Origin` validation middleware, Helmet security headers, and strict CORS allowlisting.

### Phase 6: Advanced Auth (2FA, Passkeys, OAuth 2.0 & RBAC)
- **TOTP 2FA:** Authenticator app setup with QR code generation (`otplib` + `qrcode`) and 8 single-use hashed recovery codes.
- **Passkeys / WebAuthn:** Passwordless registration and biometric/hardware-key login using `@simplewebauthn/server` and `@simplewebauthn/browser`.
- **OAuth 2.0 / OIDC:** Manual Authorization Code flow with **PKCE (`S256`)**, one-time Redis CSRF `state`, and verified-email account linking for **Google** and **GitHub**.
- **RBAC & Admin Security Panel:** Role middleware (`requireRole`), locked-account inspection, and forced session revocation.
- **Immutable Security Audit Log:** Tracks `LOGIN_SUCCESS`, `LOGIN_FAILED`, `2FA_ENABLED`, `PASSWORD_RESET`, `SESSION_REVOKED`, `OAUTH_LINKED`, `PASSKEY_LOGIN_SUCCESS`, and `REUSE_DETECTED`.

### Phase 7: Verification, Load Testing & Deployment
- **Automated Security Suite (`Vitest` + `Supertest`):** Tests enumeration defense on `/forgot-password`, concurrent `/refresh` grace window handling, instant JWT revocation on `/logout-all`, and token-family revocation on replay attacks.
- **Interactive Demo Simulator:** Isolated `/api/auth/demo/simulate-replay` endpoint to demonstrate reuse detection live without logging out the active session.
- **Cloud Deployment:** Deployed backend on **AWS Lambda** (Node.js 24.x via `serverless-http` and GitHub Actions CI/CD) and frontend on **Vercel** with SPA routing.

---

## Load Testing (`k6`)

Run the load test against `GET /api/auth/me` using Docker:

```bash
docker run --rm -i -v "${PWD}:/scripts" -e BASE_URL=[http://host.docker.internal:5000](http://host.docker.internal:5000) -e ACCESS_TOKEN=<your_access_token_without_quotes> grafana/k6 run /scripts/tests/load_test_me.js
```

| Metric | Result (50 VUs, 40s) |
| :--- | :--- |
| **Total Requests** | **2,620** |
| **Throughput** | **64.69 req/s** |
| **Error Rate** | **0.00%** (0 / 2,620 failed) |
| **Median Latency** | **184.96 ms** |
| **p(95) Latency** | **756.21 ms** |

---

## Distribution & Packaging

Beyond the live deployment on `main`, the backend is packaged in **three standalone formats** on isolated Git branches so you can adopt it however you prefer:

### 1. Docker Image (`docker-packaging` branch)
Run the authentication engine as a standalone microservice alongside any backend language (Node.js, Python/FastAPI, Go, Java).

```bash
# Pull & run with your own environment variables
docker pull YOUR_DOCKERHUB_USERNAME/custom-auth-backend:latest
docker run -p 5000:5000 --env-file .env YOUR_DOCKERHUB_USERNAME/custom-auth-backend:latest
```
*Includes a multi-stage `node:24-slim` `Dockerfile` (with precompiled Linux `argon2` binaries) and a `docker-compose.yml` bundling MongoDB and Redis.*

### 2. Reusable npm Package (`npm-packaging` branch)
Install `@shu7620/auth-engine` directly inside an existing Express application and mount its router and middleware.

```bash
npm install @shu7620/auth-engine express mongoose
```

```javascript
import express from "express";
import cookieParser from "cookie-parser";
import { createAuth } from "@shu7620/auth-engine";

const app = express();
app.use(express.json());
app.use(cookieParser());

const auth = createAuth({
  mongoUri: process.env.MONGO_URI,
  redisUrl: process.env.REDIS_URL,
  jwtSecret: process.env.JWT_SECRET,
  clientUrl: process.env.CLIENT_URL,
});

await auth.connectDB();
app.use("/api/auth", auth.router);

// Protect custom routes using exported middleware
app.get("/api/admin/stats", auth.requireAuth, auth.requireRole("admin"), (req, res) => {
  res.json({ user: req.user });
});
```

### 3. CLI Scaffolder (`cli-scaffolder` branch)
Generate the complete, editable source code directly inside your own project folder with one command (no black-box code hidden in `node_modules`).

```bash
npx @shu7620/create-auth my-auth-app
cd my-auth-app
cp .env.example .env   # Fill in MONGO_URI, REDIS_URL, JWT_ACCESS_SECRET, etc.
npm run dev
```

---

## License

MIT — Built by **Shubham Mandal** ([shu7620](https://github.com/shu7620))
````[cite: 29]
