import mongoose from "mongoose";
import { createApp } from "./app.js";
import { connectDb } from "./config/db.js";
import { env } from "./config/env.js";
import { ensureBootstrapAdmin } from "./services/bootstrapAdmin.js";

function formatDbTroubleshooting(uri, error) {
  const maskedUri = uri.replace(/\/\/[^@/]*@/, "//***@");
  const lines = [
    `\nCould not connect to MongoDB at ${maskedUri}`,
    `Reason: ${error.message}\n`,
  ];

  if (uri.startsWith("mongodb+srv://") && (error.message.includes("querySrv") || error.code === "ECONNREFUSED")) {
    lines.push(
      "Troubleshooting (MongoDB Atlas SRV DNS failure):",
      "  1. Your network/DNS blocked SRV lookups (_mongodb._tcp) or you are offline.",
      "  2. Check Atlas Network Access (IP Whitelist) and internet connectivity, OR",
      "  3. Use Atlas's Standard Connection String (mongodb://host1:27017,host2:27017,...) in .env, OR",
      "  4. Switch MONGODB_URI in .env to local MongoDB: mongodb://127.0.0.1:27017/wufix",
    );
  } else {
    lines.push(
      "Troubleshooting (Local MongoDB):",
      "  1. Ensure the MongoDB Windows Service ('MongoDB Server') is running (services.msc or 'net start MongoDB').",
      "  2. Verify MONGODB_URI in .env is set to: mongodb://127.0.0.1:27017/wufix",
    );
  }

  lines.push("\nSee docs/mongodb-setup.md for full setup instructions.\n");
  return lines.join("\n");
}

try {
  await connectDb();
} catch (error) {
  console.error(formatDbTroubleshooting(env.mongoUri, error));
  process.exit(1);
}

try {
  await ensureBootstrapAdmin();
} catch (error) {
  console.error("[admin] could not create the first administrator:", error);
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
