import mongoose from "mongoose";
import { createApp } from "./app.js";
import { connectDb } from "./config/db.js";
import { env } from "./config/env.js";

try {
  await connectDb();
} catch (error) {
  console.error(`\nCould not connect to MongoDB at ${env.mongoUri.replace(/\/\/[^@/]*@/, "//***@")}\n${error.message}\n`);
  console.error("Start MongoDB (or fix MONGODB_URI in .env) and run again. See docs/mongodb-setup.md.\n");
  process.exit(1);
}

const server = createApp().listen(env.port, () => {
  console.log(`WUfix is running on http://localhost:${env.port}  (${env.nodeEnv})`);
});

async function shutdown(signal) {
  console.log(`\n${signal} received — shutting down…`);
  server.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
["SIGINT", "SIGTERM"].forEach((signal) => process.on(signal, () => shutdown(signal)));
