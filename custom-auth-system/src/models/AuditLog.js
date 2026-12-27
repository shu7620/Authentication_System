import mongoose from "mongoose";

export const AUDIT_EVENTS = [
  "REGISTER",
  "EMAIL_VERIFIED",
  "LOGIN_SUCCESS",
  "LOGIN_FAILED",
  "LOGIN_LOCKED",
  "LOGOUT",
  "LOGOUT_ALL",
  "PASSWORD_RESET_REQUESTED",
  "PASSWORD_RESET_COMPLETED",
  "2FA_ENABLED",
  "2FA_LOGIN_SUCCESS",
  "2FA_LOGIN_FAILED",
  "RECOVERY_CODE_USED",
  "SESSION_REVOKED",
  "REUSE_DETECTED",
  //* Reserved for upcoming phases:
  "PASSKEY_REGISTERED",
  "PASSKEY_LOGIN_SUCCESS",
  "OAUTH_LINKED",
  "OAUTH_LOGIN_SUCCESS",
  "API_KEY_CREATED",
  "API_KEY_REVOKED",
  "ADMIN_FORCE_REVOKE",
];

const auditLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null, //* Null for failed logins on non-existent emails
      index: true,
    },
    event: {
      type: String,
      enum: AUDIT_EVENTS,
      required: true,
      index: true,
    },
    ipAddress: {
      type: String,
      default: "unknown",
    },
    userAgent: {
      type: String,
      default: "unknown",
    },
    //* Store safe, non-sensitive context only (NEVER passwords, tokens, or OTPs!)
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false }, //* Immutable: no updatedAt needed
  }
);

//* Fast lookup for a user's "Recent Security Activity" feed
auditLogSchema.index({ userId: 1, createdAt: -1 });

//* Auto-expire logs after 90 days to protect free-tier storage (adjust as needed)
auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);