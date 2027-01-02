import mongoose from "mongoose";
import { getAuthConfig } from "../core/config.js";

export const connectDB = async (uri) => {
  try {
    const mongoUri = uri || getAuthConfig().mongoUri;
    const conn = await mongoose.connect(mongoUri);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.log(`MongoDB connection error: ${error.message}`);
    process.exit(1);
  }
};