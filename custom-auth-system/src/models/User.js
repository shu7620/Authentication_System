import mongoose from "mongoose";

const UserSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true, //* Creates a unique index to prevent duplicate accounts
      lowercase: true, //* Normalizes "User@Mail.com" -> "user@mail.com"
      trim: true,
    },
    passwordHash: {
      type: String,
      required: [true, "Password is required"],
      select: false, //* select: false prevents accidentally leaking the password hash in queries
    },
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    //* Tracks when a user last changed their password or logged out everywhere.
    //* Any JWT issued *before* this timestamp can be rejected immediately.
    tokenVersion: {
      type: Number,
      default: 0,
    },
    //* Soft delete flag preserves audit trails without allowing login
    isDeleted: {
      type: Boolean,
      default: false,
    },
    //* Updated fr 2FA
    twoFactorEnabled: {
      type: Boolean,
      default: false,
    },
    twoFactorSecret: {
      type: String,
      select: false,
    },
    //* Store SHA-256 hashes of one-time recovery codes (never plaintext)
    twoFactorRecoveryCodes: {
      type: [String],
      select: false,
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

export const User = mongoose.model("User", UserSchema);
