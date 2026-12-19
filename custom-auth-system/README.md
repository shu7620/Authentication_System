
<TODO: Phase 1: Core Architecture & Data Modeling	Database & User Schema	Designing users, sessions, and verification_tokens tables; enforcing unique normalized emails; soft-deletes & audit timestamps.

<TODO: Phase 2: Secure Registration & Password Storage	Cryptography	Hashing with Argon2id (OWASP's #1 choice for memory-hard GPU/ASIC resistance, avoiding bcrypt's 72-byte truncation limit); input validation (length/passphrases over arbitrary character rules); preventing user enumeration.

<TODO: Phase 3: Login & Session Management	Stateful vs. Stateless	Verifying hashes in constant time; generating CSPRNG session IDs (at least 64 bits of entropy) or short-lived Access JWTs + rotating Refresh Tokens stored in DB/Redis; setting HttpOnly, Secure, SameSite=Lax/Strict cookies.

<TODO: Phase 4: Account Lifecycle & Recovery	Token Workflows	Email verification links; secure "Forgot Password" flow (single-use, hashed, time-limited tokens that invalidate all active sessions on reset); logout (single device vs. logout everywhere).

<TODO: Phase 5: Attack Surface Hardening	Security Engineering	Rate limiting / exponential backoff on login; CSRF protection; session fixation protection (rotating session ID on privilege elevation/login); auditing failed attempts & suspicious IP changes.

<TODO: Phase 6: Advanced Auth (Bonus/Production)	Modern Standards	TOTP-based 2FA (Authenticator apps + single-use hashed recovery codes); Role-Based Access Control (RBAC) middleware; OAuth 2.0 / OIDC "Sign in with Google" basics. 