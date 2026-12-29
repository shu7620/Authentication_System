import crypto from "crypto";

/**
// * Generates a random 32-byte code_verifier and its SHA-256 base64url code_challenge.
 */

export const generatePKCE = () => {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");

  return { codeVerifier, codeChallenge };
};

/**
// * Generates an unpredictable CSRF state parameter bound to this OAuth attempt.
 */

export const generateOAuthState = () => {
  return crypto.randomBytes(24).toString("hex");
};
