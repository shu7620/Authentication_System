# @shu7620/auth-engine

A production-ready Express, MongoDB, and Redis authentication engine featuring **Argon2id**, dual-token rotation with reuse detection, **TOTP 2FA**, **WebAuthn Passkeys**, **OAuth 2.0 with PKCE (`S256`)**, RBAC, and immutable audit logging.

## Installation

```bash
npm install @shu7620/auth-engine express mongoose
```

## Quick Start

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
  backendUrl: process.env.BACKEND_URL,
  isProd: process.env.NODE_ENV === "production",
  // Optional: override Brevo with your own email provider
  sendEmail: async ({ to, subject, html }) => {
    // ...your email logic
  },
});

await auth.connectDB();
app.use("/api/auth", auth.router);

// Protect custom routes
app.get("/api/admin", auth.requireAuth, auth.requireRole("admin"), (req, res) => {
  res.json({ user: req.user });
});

app.listen(5000);
```

## Configuration Options

| Option | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `mongoUri` | `string` | Yes | MongoDB connection URI |
| `redisUrl` | `string` | Yes | Redis connection URL (`redis://` or `rediss://`) |
| `jwtSecret` | `string` | Yes | Secret used to sign HS256 Access JWTs |
| `clientUrl` | `string` | Yes | Allowed frontend origin (no trailing slash) |
| `backendUrl` | `string` | No | Public backend URL for OAuth callbacks |
| `accessTokenTtl` | `string` | No | Access JWT lifetime (default: `"15m"`) |
| `refreshTokenTtlDays` | `number` | No | Refresh token lifetime in days (default: `7`) |
| `isProd` | `boolean` | No | Enables `Secure` + `SameSite=None` cookies |
| `sendEmail` | `function` | No | Custom async `({ to, subject, html })` sender |
| `oauth` | `object` | No | Google & GitHub `clientId` / `clientSecret` |
| `webauthn` | `object` | No | `rpName`, `rpId`, and `origin` for Passkeys |

## Exported API

- `createAuth(config)` — initializes config and returns `{ router, connectDB, requireAuth, requireRole, logAuditEvent }`.
- `requireAuth` — verifies Bearer Access JWT and Redis `tokenVersion`.
- `requireRole(...roles)` — restricts routes to specific user roles.
- `logAuditEvent({ userId, event, req, metadata })` — writes to the immutable `AuditLog`.

## Key Endpoints

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`
- `POST /api/auth/logout`, `POST /api/auth/logout-all`, `GET /api/auth/me`
- `POST /api/auth/2fa/setup`, `POST /api/auth/2fa/enable`, `POST /api/auth/2fa/verify-login`
- `POST /api/auth/passkey/register/*`, `POST /api/auth/passkey/login/*`
- `GET /api/auth/oauth/:provider`, `GET /api/auth/oauth/:provider/callback`

## License

MIT