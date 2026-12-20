import { z } from "zod";

export const registerSchema = z.object({
  email: z
    .string({ required_error: "Email is required" })
    .trim()
    .toLowerCase() // Normalize before validation & DB lookup
    .email("Please provide a valid email address")
    .max(254, "Email is too long"),
  password: z
    .string({ required_error: "Password is required" })
    .min(8, "Password must be at least 8 characters long")
    //* Cap max length to prevent DoS attacks where an attacker sends a 10MB password
    //* to force Argon2id to burn excessive CPU/memory.
    .max(128, "Password cannot exceed 128 characters"),
});

export const loginSchema = z.object({
  email: z
    .string({ required_error: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address"),
  password: z
    .string({ required_error: "Password is required" })
    .min(1, "Password is required")
    .max(128, "Password cannot exceed 128 characters"),
});

export const emailOnlySchema = z.object({
  email: z
    .string({ required_error: "Email is required" })
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address")
    .max(254),
});

export const verifyEmailSchema = z.object({
  token: z
    .string({ required_error: "Verification token is required" })
    .min(32, "Invalid token format"),
});

export const resetPasswordSchema = z.object({
  token: z
    .string({ required_error: "Reset token is required" })
    .min(32, "Invalid token format"),

  newPassword: z
    .string({ required_error: "New Password is required" })
    .min(8, "Password must be at least 8 characters long")
    .max(128, "Password cannot exceed 128 characters"),
});
