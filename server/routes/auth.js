import { Router } from "express";
import { SESSION_COOKIE } from "../config/constants.js";
import { loginPerAccount, loginPerAddress } from "../middleware/rateLimits.js";
import { requireUser } from "../middleware/auth.js";
import { User } from "../models/index.js";
import { verifyAgainstDummy, verifyPassword } from "../services/passwords.js";
import { fail } from "../utils/ApiError.js";
import { normalizeEmail } from "../utils/validators.js";

const router = Router();
const callback = (fn) => (req) => new Promise((resolve, reject) => fn(req, (error) => (error ? reject(error) : resolve())));
const regenerate = callback((req, done) => req.session.regenerate(done));
const save = callback((req, done) => req.session.save(done));
const destroy = callback((req, done) => req.session.destroy(done));

/** POST /api/auth/login  { email, password } → { user } */
router.post("/login", loginPerAddress(), loginPerAccount(), async (req, res) => {
  const email = normalizeEmail(typeof req.body?.email === "string" ? req.body.email : "");
  const password = typeof req.body?.password === "string" ? req.body.password.slice(0, 200) : "";

  const user = email ? await User.findOne({ email }).select("+password_hash") : null;
  const valid = user ? await verifyPassword(password, user.password_hash) : (await verifyAgainstDummy(password), false);
  // One generic message for "no such account" and "wrong password" so accounts cannot be probed.
  if (!valid) fail("Incorrect Gmail or password.", 401, "invalid_credentials");

  if (user.account_status === "Pending") fail("Your registration is still waiting for administrator approval. You can sign in as soon as it is approved.", 403, "account_pending");
  if (user.account_status === "Rejected") fail(`Your registration was not approved.${user.rejection_reason ? ` Reason: ${user.rejection_reason}` : ""}`, 403, "account_rejected");
  if (user.account_status === "Suspended") fail("Your account is suspended. Please contact the administrator.", 403, "account_suspended");

  await regenerate(req); // a fresh session id on every sign-in (prevents session fixation)
  req.session.userId = user.user_id;
  await save(req);
  res.json({ user: user.toPublic() });
});

/** GET /api/auth/me → { user } or 401 (used when the page loads to re-open a session). */
router.get("/me", requireUser(), (req, res) => res.json({ user: req.user.toPublic() }));

/** POST /api/auth/logout → 204 */
router.post("/logout", async (req, res) => {
  if (req.session) await destroy(req);
  res.clearCookie(SESSION_COOKIE);
  res.status(204).end();
});

export default router;
