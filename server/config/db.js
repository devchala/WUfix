import dns from "node:dns";
import mongoose from "mongoose";
import { env } from "./env.js";
import "../models/index.js";
import { ensureReferenceData } from "../models/index.js";

// A "$"-operator smuggled inside a value can never act as a query operator (defence in depth against NoSQL injection).
mongoose.set("sanitizeFilter", true);
mongoose.set("strictQuery", true);

function isSrvDnsRefused(error, uri) {
  if (!uri.startsWith("mongodb+srv://")) return false;
  const msg = String(error?.message || "");
  return error?.code === "ECONNREFUSED" || msg.includes("querySrv") || msg.includes("ENOTFOUND");
}

export async function connectDb(uri = env.mongoUri) {
  const options = {
    serverSelectionTimeoutMS: 8000,
    family: 4, // Prefer IPv4 to avoid Windows localhost (::1 vs 127.0.0.1) and dual-stack timeouts
  };

  try {
    await mongoose.connect(uri, options);
  } catch (error) {
    // Windows / local router DNS resolvers often refuse SRV queries required by mongodb+srv://.
    // Retry once using public DNS resolvers (Cloudflare + Google) for SRV resolution before failing.
    if (isSrvDnsRefused(error, uri)) {
      dns.setServers(["1.1.1.1", "8.8.8.8"]);
      await mongoose.connect(uri, options);
    } else {
      throw error;
    }
  }

  // Build the unique indexes before the first request, then make sure the form lists exist.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  await ensureReferenceData();
  return mongoose.connection;
}

export const disconnectDb = () => mongoose.disconnect();
