import serverless from "serverless-http";
import mongoose from "mongoose";
import app from "./app.js";
import { connectDB } from "./config/db.js";

const serverlessHandler = serverless(app);

export const handler = async (event, context) => {
  //* Imp: tells lambda not to wait for open MongoDB/Redis sockets to close
  context.callbackWaitsForEmptyEventLoop = false;

  //* connect to MongoDB only on cold start (readyState 1=connected)
  if (mongoose.connection.readyState !== 1) {
    await connectDB();
  }

  return serverlessHandler(event, context);
};
