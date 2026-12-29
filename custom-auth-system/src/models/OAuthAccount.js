import mongoose from "mongoose";

const oauthAccountSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: ["google", "github"],
      required: true,
    },
    //* The immutable unique user ID returned by Google ("sub") or GitHub ("id")
    providerAccountId: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
    },
  },
  {
    timestamps: true,
  },
);

//* Prevent the same provider account from linking to two different users
oauthAccountSchema.index(
  { provider: 1, providerAccountId: 1 },
  { unique: true },
);

export const OAuthAccount = mongoose.model("OAuthAccount", oauthAccountSchema);
