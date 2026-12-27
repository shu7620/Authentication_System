import { AuditLog } from "../models/AuditLog.js";

/**
// * Safely appends an immutable security event to AuditLog.
// * Designed as fire-and-forget: never throws or breaks the caller's auth flow.
 */

export const logAuditEvent = async ({
  userId = null,
  event,
  req,
  metadata = {},
}) => {
  try {
    await AuditLog.create({
      userId,
      event,
      ipAddress: req?.ip || req?.headers?.["x-forward-for"] || "unknown",
      userAgent: req?.headers?.["user-agent"] || "unknown",
      metadata,
    });
  } catch (error) {
    // Log to stderr for observability, but NEVER throw back into auth controllers
    console.error(`[AuditLog Error] Failed to record ${event}:`, error.message);
  }
};
