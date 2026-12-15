import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { normalizeEmail } from "../utils/validators.js";

const handler = (_req, res) =>
  res.status(429).json({ error: { code: "rate_limited", message: "Too many attempts. Please wait a few minutes and try again." } });

const common = { standardHeaders: "draft-7", legacyHeaders: false, handler };

/** Failed sign-ins only: 10 per 15 minutes for one e-mail from one address … */
export const loginPerAccount = (max = 10) =>
  rateLimit({
    ...common, windowMs: 15 * 60 * 1000, max, skipSuccessfulRequests: true,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? "")}|${normalizeEmail(req.body?.email)}`,
  });

/** … and 60 per 15 minutes for one address overall (campuses share addresses, so this is generous). */
export const loginPerAddress = (max = 60) =>
  rateLimit({ ...common, windowMs: 15 * 60 * 1000, max, skipSuccessfulRequests: true, keyGenerator: (req) => ipKeyGenerator(req.ip ?? "") });

/** Self-registration: 20 per hour per address. */
export const registerLimiter = (max = 20) =>
  rateLimit({ ...common, windowMs: 60 * 60 * 1000, max, keyGenerator: (req) => ipKeyGenerator(req.ip ?? "") });

/** Wrong "current password" attempts while changing a password: 10 per 15 minutes per signed-in person. */
export const passwordChangeLimiter = (max = 10) =>
  rateLimit({ ...common, windowMs: 15 * 60 * 1000, max, skipSuccessfulRequests: true, keyGenerator: (req) => `user:${req.user?.user_id ?? "none"}` });
