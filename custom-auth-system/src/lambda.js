import serverless from "serverless-http";
import mongoose from "mongoose";
import app from "./app.js";
import { connectDB } from "./config/db.js";

let isConnected = false;

const ensureConnections = async () => {
  if (!isConnected || mongoose.connection.readyState !== 1) {
    await connectDB();
    isConnected = true;
  }
};

const serverlessHandler = serverless(app);

export const handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  await ensureConnections();
  return serverlessHandler(event, context);
};