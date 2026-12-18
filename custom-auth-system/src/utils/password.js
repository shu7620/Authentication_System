//We isolate cryptography in its own module so our controllers stay clean and we can tune Argon2id cost parameters in one place.
import argon2 from "argon2";

const ARGON2_OPTIONS = {
  type: argon2.argon2id, // Hybrid mode: resists both GPU cracking and side-channel attacks
  memoryCost: 65536, // 64 MB of RAM per hash (makes parallel brute-forcing expensive)
  timeCost: 3, // 3 iterations over memory
  parallelism: 1, // 1 thread per hash (prevents starving the Node event loop under load)
};

/**
 * Hashes a plaintext password using Argon2id with a random cryptographic salt.
 * Note: argon2 automatically generates a unique 16-byte salt and embeds it
 * directly inside the returned hash string.
 */
export const hashPassword = async (plainPassword) => {
  return argon2.hash(plainPassword, ARGON2_OPTIONS);
};

/**
 * Verifies a plaintext password against a stored Argon2id hash.
 * Uses constant-time comparison internally to defend against timing attacks.
 * We'll use this heavily in Phase 3 (Login).
 */
export const verifyPassword = async (storedHash, plainPassword) => {
  return argon2.verify(storedHash, plainPassword);
};
