# Custom Production-Grade Authentication System

A full-stack, security-first authentication engine built from scratch using **Node.js, Express, MongoDB, Redis (Upstash), and React**—engineered to demonstrate real-world session security, token-family rotation, passwordless authentication, and observability.

## Core Architecture

```mermaid
flowchart LR
    Client[React + Vite UI<br/>In-Memory Access JWT] -->|Bearer JWT / HttpOnly Cookie| API[Express Auth API]
    API -->|Token Version & Grace Window| Redis[(Redis / Upstash)]
    API -->|Argon2id Users, Refresh Families,<br/>Passkeys, OAuth, AuditLog| Mongo[(MongoDB Atlas)]
    API -->|Transactional Emails| Brevo[Brevo HTTP API]
    API -->|OAuth 2.0 + PKCE| Providers[Google / GitHub]
```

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

## Security Features

- **Password Hashing:** `Argon2id` with timing-attack defense (dummy hash verification on unknown emails).
- **Dual-Token Architecture:** Short-lived stateless Access JWTs (in-memory on client) + long-lived opaque Refresh Tokens (`HttpOnly`, `SameSite`, SHA-256 hashed in MongoDB/Redis).
- **Token Family Rotation:** Strict reuse detection with a 10-second Redis grace window for concurrent browser requests.
- **Instant Revocation:** `tokenVersion` cached in Redis for immediate invalidation of unexpired Access JWTs on `logout-all` or password reset.
- **Multi-Factor & Passwordless:** TOTP 2FA with single-use recovery codes + WebAuthn / Passkeys (`@simplewebauthn/server` & `browser`).
- **OAuth 2.0 / OIDC:** Manual Authorization Code flow with **PKCE (`S256`)**, Redis CSRF `state`, and verified-email account linking (Google & GitHub).
- **RBAC & Observability:** Role middleware (`requireRole`), Admin Security Panel, and immutable `AuditLog` with interactive replay-attack simulation.
- **Rate Limiting:** Redis-backed per-IP limiters (`authGeneralLimiter`, `loginLimiter`, `emailActionLimiter`) with a safe non-production dev bypass.

## Threat Model

| Threat | Mitigation |
| :--- | :--- |
| XSS token theft | Access JWT stored in memory only; Refresh Token locked in `HttpOnly` cookie. |
| Refresh token replay | One-time rotation + `familyId` revocation + `REUSE_DETECTED` audit alert. |
| Concurrent tab false positives | 10-second Redis grace window (`rt:grace:<hash>`) caches the rotated result. |
| User enumeration | Identical `200` responses & dummy Argon2id hashing on `/register`, `/login`, and `/forgot-password`. |
| Credential stuffing / brute force | Redis-backed per-IP rate limiting + per-account failed-login lockout. |
| OAuth code interception / CSRF | Manual PKCE (`S256`) + one-time Redis-stored `state` parameter. |
| Stolen Access JWT after logout | `tokenVersion` mismatch in Redis rejects unexpired JWTs immediately. |

## Verification & Load Benchmarks

### Automated Security Suite (`Vitest` + `Supertest`)
Run `npm test` to verify:
1. Enumeration defense on `/forgot-password`.
2. Concurrent `/refresh` grace window handling.
3. Immediate unexpired JWT revocation on `/logout-all`.
4. Token-family nuke & `REUSE_DETECTED` audit logging on replay.

### Load Test (`k6` on `GET /api/auth/me`)
Measured against 50 concurrent VUs over 40s (remote MongoDB Atlas + Upstash Redis):

| Metric | Result |
| :--- | :--- |
| Total Requests | **2,620** |
| Throughput | **64.69 req/s** |
| Error Rate | **0.00%** (0 / 2,620 failed) |
| Median Latency | **184.96 ms** |
| p(95) Latency | **756.21 ms** |