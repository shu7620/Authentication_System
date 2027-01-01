# @shu7620/create-auth

Scaffold a production-grade **Node.js, Express, MongoDB, and Redis** authentication system directly into your project with a single command.

Unlike black-box auth libraries hidden inside `node_modules`, this CLI copies the complete, modular source code into your repository—giving you **100% ownership** to customize schemas, routes, email templates, and security policies.

---

## Quick Start

```bash
npx @shu7620/create-auth my-auth-app
cd my-auth-app
cp .env.example .env   # Fill in your MongoDB, Redis, and JWT secrets
npm run dev
```

*(If you omit the folder name, it defaults to `./auth-service`.)*

---

## What Gets Scaffolded

```text
my-auth-app/
├── src/
│   ├── config/          # MongoDB (Mongoose) & Redis (ioredis) connections
│   ├── controllers/     # Auth, Admin, OAuth 2.0, Passkeys, 2FA, Demo replay
│   ├── middleware/      # JWT auth, RBAC, CSRF Origin check, Redis rate limiters
│   ├── models/          # User, RefreshToken, VerificationToken, OAuthAccount, Passkey, AuditLog
│   ├── routes/          # Modular Express route definitions
│   ├── utils/           # Argon2id hashing, JWT/tokens, PKCE, email, audit logger
│   ├── validators/      # Zod request validation schemas
│   ├── app.js           # Configured Express app with Helmet, CORS, and /health
│   └── server.js        # Entry point (connects DB & starts server)
├── .env.example         # Template for required & optional environment variables
└── package.json         # ESM project config with start & dev scripts
```

---

## Features Included

- **Password Security:** Argon2id hashing (`64 MB` memory, constant-time verification) with timing-attack and email-enumeration defenses.
- **Dual-Token Architecture:** Short-lived in-memory Access JWT (`HS256`) + opaque `HttpOnly` Refresh Token cookie.
- **Token Family Rotation & Reuse Detection:** Tracks device session families with a **10-second Redis grace window** for concurrent tabs. Replaying a revoked token nukes the entire session family.
- **Instant Revocation:** Redis-cached `tokenVersion` checks allow `logout-all` and password resets to invalidate unexpired Access JWTs immediately.
- **Multi-Factor & Passwordless Auth:**
  - **TOTP 2FA** (QR code setup + 8 single-use hashed recovery codes)
  - **WebAuthn Passkeys** (`@simplewebauthn/server` registration & login)
  - **OAuth 2.0 with PKCE (`S256`)** for Google & GitHub with safe account linking
- **Hardening & Observability:**
  - Redis-backed rate limiting (`authGeneralLimiter`, `loginLimiter`, `emailActionLimiter`)
  - Account lockout tracking per `email + IP`
  - CSRF `Origin` validation middleware
  - **RBAC** (`requireRole`) & Admin security panel endpoints
  - Immutable `AuditLog` tracking login, 2FA, OAuth, passkey, and reuse-detection events
- **Built-in Demo Simulator:** Isolated `/api/auth/demo/simulate-replay` endpoint to demonstrate token-family reuse detection without logging out the user.

---

## Environment Variables

Copy `.env.example` to `.env` and configure the following:

### Required
| Variable | Example | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | Port for the Express server |
| `NODE_ENV` | `development` | Set to `production` to enable `Secure` + `SameSite=None` cookies |
| `MONGO_URI` | `mongodb://localhost:27017/authdb` | MongoDB connection string |
| `REDIS_URL` | `redis://localhost:6379` | Redis URL (`rediss://` automatically enables TLS) |
| `JWT_ACCESS_SECRET` | `your-64-char-random-secret` | Secret for signing HS256 Access JWTs |
| `CLIENT_URL` | `http://localhost:5173` | Allowed frontend origin(s), comma-separated (no trailing slash) |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | Allowed origins for CSRF `verifyOrigin` middleware |

### Optional (Defaults / Feature-Specific)
| Variable | Default | Description |
| :--- | :--- | :--- |
| `ACCESS_TOKEN_TTL` | `15m` | Access JWT expiration |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | Refresh token lifetime in days |
| `DISABLE_RATE_LIMIT` | `false` | Set `true` in non-production for load testing |
| `BACKEND_URL` | `http://localhost:5000` | Public backend URL used to build OAuth callback URIs |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | — | Enables Google OAuth 2.0 login |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | — | Enables GitHub OAuth 2.0 login |
| `WEBAUTHN_RP_NAME` | `AuthEngine` | Relying party display name for Passkeys |
| `WEBAUTHN_RP_ID` | `localhost` | Relying party domain for Passkeys |
| `WEBAUTHN_ORIGIN` | `http://localhost:5173` | Expected frontend origin for WebAuthn verification |

---

## API Overview

| Group | Base Path | Key Endpoints |
| :--- | :--- | :--- |
| **Core Auth** | `/api/auth` | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `POST /logout-all`, `GET /me` |
| **Email & Password** | `/api/auth` | `POST /verify-email`, `POST /resend-verification`, `POST /forgot-password`, `POST /reset-password` |
| **2FA (TOTP)** | `/api/auth` | `POST /2fa/setup`, `POST /2fa/enable`, `POST /2fa/verify-login` |
| **Sessions & Logs** | `/api/auth` | `GET /sessions`, `DELETE /sessions/:familyId`, `GET /audit-logs` |
| **Passkeys** | `/api/auth/passkey` | `POST /register/options`, `POST /register/verify`, `POST /login/options`, `POST /login/verify`, `GET /`, `DELETE /:id` |
| **OAuth 2.0** | `/api/auth/oauth` | `GET /:provider`, `GET /:provider/callback` (`google`, `github`) |
| **Admin (RBAC)** | `/api/admin` | `GET /users`, `GET /alerts`, `GET /locked-accounts`, `DELETE /locked-accounts`, `POST /users/:userId/revoke-sessions` |
| **Demo** | `/api/auth/demo` | `POST /simulate-replay` |
| **Health** | `/health` | `GET /health` (returns server & Redis ping status) |

---

## Requirements

- **Node.js** `>= 18.0.0` (Node 20/24 LTS recommended)
- Running **MongoDB** and **Redis** instances (local or managed, e.g., MongoDB Atlas + Upstash Redis)

---

## Scripts (Inside Scaffolded App)

```bash
npm run dev    # Runs with Node --watch for local development
npm start      # Runs node src/server.js for production
```

---

## License

MIT