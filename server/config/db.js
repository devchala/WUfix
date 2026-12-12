import mongoose from "mongoose";
import { env } from "./env.js";
import "../models/index.js";
import { ensureReferenceData } from "../models/index.js";

// A "$"-operator smuggled inside a value can never act as a query operator (defence in depth against NoSQL injection).
mongoose.set("sanitizeFilter", true);
mongoose.set("strictQuery", true);

export async function connectDb(uri = env.mongoUri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  // Build the unique indexes before the first request, then make sure the form lists exist.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  await ensureReferenceData();
  return mongoose.connection;
}

export const disconnectDb = () => mongoose.disconnect();
