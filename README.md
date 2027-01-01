<div align="center">

# Custom Production-Grade Authentication System
[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://frontend-eta-dun-54.vercel.app)
[![Backend API](https://img.shields.io/badge/Backend_API-AWS_Lambda-FF9900?style=for-the-badge&logo=awslambda&logoColor=white)](https://tu7vjfwifim56wtq4wlrwpvui40qjhoq.lambda-url.ap-south-1.on.aws/health)

**A full-stack, security-first authentication engine built from scratch—engineered for real-world session security, token-family rotation, passwordless authentication, and observability.**

[![Node.js](https://img.shields.io/badge/Node.js-24.x-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5.x-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Redis](https://img.shields.io/badge/Redis-Upstash-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://upstash.com/)
[![React](https://img.shields.io/badge/React-Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![AWS Lambda](https://img.shields.io/badge/AWS_Lambda-Serverless-FF9900?style=for-the-badge&logo=awslambda&logoColor=white)](https://aws.amazon.com/lambda/)
[![Vercel](https://img.shields.io/badge/Vercel-Frontend-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://vercel.com/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)



[Architecture](#-core-architecture) • [Security Features](#-security-features) • [Threat Model](#-threat-model) • [Tech Stack](#-tech-stack) • [Benchmarks](#-verification--load-benchmarks) • [Deployment & Packaging](#-deployment--packaging)

</div>

---

## Overview

Most authentication tutorials stop at hashing a password and returning a JWT. This project implements **production-grade identity and session management** end-to-end—covering dual-token lifecycles, Redis-backed instant revocation, refresh-token reuse detection with concurrency grace windows, **TOTP 2FA**, **WebAuthn Passkeys**, **OAuth 2.0 with PKCE (`S256`)**, **RBAC**, and an immutable **AuditLog** with an interactive replay-attack simulator.

---

## Core Architecture

```mermaid
flowchart LR
    Client[React + Vite UI<br/>In-Memory Access JWT] -->|Bearer JWT / HttpOnly Cookie| API[Express Auth API]
    API -->|Token Version & Grace Window| Redis[(Redis / Upstash)]
    API -->|Argon2id Users, Refresh Families,<br/>Passkeys, OAuth, AuditLog| Mongo[(MongoDB Atlas)]
    API -->|Transactional Emails| Brevo[Brevo HTTP API]
    API -->|OAuth 2.0 + PKCE| Providers[Google / GitHub]
```

---

## Refresh Token Rotation & Reuse Detection

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant A as Express API
    participant R as Redis
    participant M as MongoDB

    U->>A: POST /api/auth/refresh (RT1 Cookie)
    A->>R: Check rt:grace:<hash(RT1)>
    alt Within 10s Grace Window (Concurrent Tab)
        R-->>A: Cached RT2 + Access JWT
        A-->>U: 200 OK (No false reuse alert)
    else Outside Grace Window
        A->>M: Lookup hash(RT1)
        alt RT1 isRevoked == true (Replay Attack!)
            A->>M: Revoke entire familyId
            A->>R: Delete all family keys
            A->>M: Log REUSE_DETECTED in AuditLog
            A-->>U: 401 Session Compromised
        else Valid RT1
            A->>M: Revoke RT1, Create RT2 (same familyId)
            A->>R: Cache RT2 & set 10s grace key for RT1
            A-->>U: 200 OK (New Access JWT + RT2 Cookie)
        end
    end
```

---

## Security Features

| Category | Implementation Details |
| :--- | :--- |
| **Password Hashing** | `Argon2id` (`64 MB` memory cost, constant-time verification) with timing-attack defense via dummy hash verification on unknown emails. |
| **Dual-Token Architecture** | Short-lived stateless Access JWTs stored strictly **in-memory** on the client + opaque Refresh Tokens in `HttpOnly`, `SameSite` cookies (SHA-256 hashed in MongoDB & Redis). |
| **Token Family Rotation** | One-time rotation with strict reuse detection and a **10-second Redis grace window** (`rt:grace:<hash>`) to prevent false-positive logouts across concurrent tabs. |
| **Instant Revocation** | `tokenVersion` cached in Redis for immediate invalidation of unexpired Access JWTs upon `logout-all`, password reset, or admin revocation. |
| **Multi-Factor & Passwordless** | **TOTP 2FA** (`otplib` + QR code + 8 single-use hashed recovery codes) and **WebAuthn / Passkeys** (`@simplewebauthn/server` & `@simplewebauthn/browser`). |
| **OAuth 2.0 / OIDC** | Manual Authorization Code flow with **PKCE (`S256`)**, one-time Redis CSRF `state`, and verified-email account linking for **Google** & **GitHub**. |
| **RBAC & Observability** | Role middleware (`requireRole`), Admin Security Panel, and immutable `AuditLog` with an interactive token-replay attack simulator. |
| **Rate Limiting** | Redis-backed per-IP limiters (`authGeneralLimiter`, `loginLimiter`, `emailActionLimiter`) with per-account failed-login lockout and a safe non-production dev bypass. |

---

## Threat Model

| Threat | Mitigation |
| :--- | :--- |
| **XSS token theft** | Access JWT stored in memory only; Refresh Token locked in an `HttpOnly` cookie. |
| **Refresh token replay** | One-time rotation + full `familyId` revocation + `REUSE_DETECTED` audit alert. |
| **Concurrent tab false positives** | 10-second Redis grace window (`rt:grace:<hash>`) caches the rotated result. |
| **User enumeration** | Identical generic responses & dummy Argon2id hashing on `/register`, `/login`, and `/forgot-password`. |
| **Credential stuffing / brute force** | Redis-backed per-IP rate limiting + per-account failed-login lockout. |
| **OAuth code interception / CSRF** | Manual PKCE (`S256`) + one-time Redis-stored `state` parameter. |
| **Stolen Access JWT after logout** | `tokenVersion` mismatch in Redis rejects unexpired JWTs immediately. |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Node.js (24.x), Express, `serverless-http`, Zod, Helmet, CORS, `cookie-parser` |
| **Authentication & Crypto** | `argon2` (`Argon2id`), `jsonwebtoken` (`HS256`), `otplib`, `qrcode`, `@simplewebauthn/server`, native `crypto` (PKCE & SHA-256) |
| **Database & Caching** | MongoDB Atlas (Mongoose), Redis / Upstash (`ioredis`, `rate-limit-redis`, `express-rate-limit`) |
| **Frontend** | React, Vite, Tailwind CSS, Axios (interceptor mutex queue), `@simplewebauthn/browser` |
| **Email & OAuth Providers** | Brevo HTTP API (transactional HTML templates), Google OAuth 2.0, GitHub OAuth 2.0 |
| **Testing & Benchmarking** | Vitest, Supertest, k6 Load Testing |
| **DevOps & Distribution** | AWS Lambda, Vercel, GitHub Actions CI/CD, Docker (multi-stage `node:24-slim`), npm |

---

## Verification & Load Benchmarks

### Automated Security Suite (`Vitest` + `Supertest`)
Run `npm test` to verify core security invariants:
1. **Enumeration defense** on `/forgot-password`.
2. **Concurrent `/refresh`** handling within the 10-second Redis grace window.
3. **Immediate revocation** of unexpired Access JWTs on `/logout-all`.
4. **Token-family nuke** & `REUSE_DETECTED` audit logging on replay attacks.

### Load Test (`k6` on `GET /api/auth/me`)
Measured against **50 concurrent VUs over 40s** (remote MongoDB Atlas + Upstash Redis):

| Metric | Result |
| :--- | :--- |
| **Total Requests** | **2,620** |
| **Throughput** | **64.69 req/s** |
| **Error Rate** | **0.00%** (0 / 2,620 failed) |
| **Median Latency** | **184.96 ms** |
| **p(95) Latency** | **756.21 ms** |

---

## Deployment & Packaging

This repository is organized across dedicated branches so the live production deployment stays cleanly isolated from distribution targets:

- **`main`** — Live production app deployed on **AWS Lambda** (backend via GitHub Actions CI/CD compiling Linux `argon2` binaries) and **Vercel** (frontend SPA).
- **`docker-packaging`** — Multi-stage `Dockerfile` (`node:24-slim`) and `docker-compose.yml` to run the auth engine as a standalone microservice with MongoDB and Redis.
- **`npm-packaging`** — Reusable Express library (`@shu7620/auth-engine`) exporting `createAuth(config)`, `requireAuth`, `requireRole`, and `logAuditEvent`.
- **`cli-scaffolder`** — One-command `npx @shu7620/create-auth` CLI generator that copies the full modular source code directly into your project.

---

<div align="center">

Built with security and engineering rigor by **Shubham Mandal** ([shu7620](https://github.com/shu7620))

</div>
