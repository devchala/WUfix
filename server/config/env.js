/** Reads and validates environment variables once, at start-up. */
import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const DEV_SECRET = "change-me-in-development-only";
const nodeEnv = process.env.NODE_ENV || "development";
const isProduction = nodeEnv === "production";

const toInt = (value, fallback) => {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

const secret = process.env.SESSION_SECRET || DEV_SECRET;
if (isProduction && (secret === DEV_SECRET || secret.length < 32)) {
  throw new Error("SESSION_SECRET must be set to a random text of at least 32 characters when NODE_ENV=production.");
}

const cookieSecureSetting = String(process.env.COOKIE_SECURE ?? "auto").toLowerCase();

export const env = {
  nodeEnv,
  isProduction,
  isTest: nodeEnv === "test",
  port: toInt(process.env.PORT, 3000),
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/wufix",
  sessionSecret: secret,
  sessionHours: toInt(process.env.SESSION_HOURS, 8) || 8,
  cookieSecure: cookieSecureSetting === "true" ? true : cookieSecureSetting === "false" ? false : "auto",
  trustProxy: toInt(process.env.TRUST_PROXY, 0),
  uploadDir: path.resolve(ROOT, process.env.UPLOAD_DIR || "./storage/uploads"),
  publicDir: path.join(ROOT, "public"),
};
