import mongoose from "mongoose";

const refreshTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true, //*Fast Lookup when revoking all sessions for user
    },
    //* Store a SHA-256 hash of the refresh token, NEVER the raw token.
    //* If the DB is dumped, attackers still can't impersonate users.
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    //* Groups all rotated tokens belonging to a single login session (e.g., one browser).
    //* If a revoked token in this family is reused, we invalidate the whole family.
    familyId: {
      type: String,
      required: true,
      index: true, //*Fast Lookup when revoking all sessions for user
    },
    isRevoked: {
      type: Boolean,
      default: false,
    },
    //* Track device/network metadata for "Active Sessions" UI & anomaly detection
    userAgent: {
      type: String,
      default: "unknown",
    },
    ipAddress: {
      type: String,
      default: "unknown",
    },
    expiresAt: {
      type: Date,
      required: true,
      //* TTL index: MongoDB automatically deletes this document once expiresAt passes
      index: { expires: 0 },
    },
  },
  {
    timestamps: true,
  },
);

export const RefreshToken = mongoose.model("RefreshToken", refreshTokenSchema);
