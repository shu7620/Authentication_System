import { z } from "zod";

export const registerSchema = z.object({
  email: z
    .email("Please provide a valid email")
    .string({ required_error: "Email is required" })
    .trim()
    .toLowerCase()
    .max(254, "Email is too long"),

  password: z
    .string({ required_error: "Password is required" })
    .min(8, "Password must be at least 8 character long.")
    // Cap max length to prevent DoS attacks where an attacker sends a 10MB password
    // to force Argon2id to burn excessive CPU/memory.
    .max(128, "Password can't exceed 128 characters."),
});
