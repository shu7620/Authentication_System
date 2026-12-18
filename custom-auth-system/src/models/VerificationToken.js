import mongoose from "mongoose";

const verificationTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    //* Always store the SHA-256 hash of the random token sent via email
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    type: {
      type: String,
      enum: ["EMAIL_VERIFICATION", "PASSWORD_RESET"],
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      //* Auto-cleanup expired verification links via MongoDB TTL index
      index: { expires: 0 },
    },
  },
  {
    timestamps: true,
  },
);

export const VerificationToken = mongoose.model(
  "VerificationToken",
  verificationTokenSchema,
);
