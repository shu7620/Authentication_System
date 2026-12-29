import mongoose from "mongoose";

const passkeySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    //* Base64URL-encoded credential ID returned by the authenticator
    credentialID: {
      type: String,
      required: true,
      unique: true,
    },
    //* Raw public key bytes stored as a Buffer (or base64 string)
    publicKey: {
      type: Buffer,
      required: true,
    },
    //* Signature counter helps detect cloned hardware keys
    counter: {
      type: Number,
      default: 0,
    },
    //* Optional friendly name (e.g., "MacBook Touch ID" or "Windows Hello")
    deviceName: {
      type: String,
      default: "Passkey Device",
      maxlength: 60,
    },
    transports: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

export const Passkey = mongoose.model("Passkey", passkeySchema);