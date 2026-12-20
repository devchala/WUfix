import { Router } from "express";
import { SESSION_COOKIE } from "../config/constants.js";
import { env } from "../config/env.js";
import { loginPerAccount, loginPerAddress, passwordChangeLimiter } from "../middleware/rateLimits.js";
import { requireUser } from "../middleware/auth.js";
import { User } from "../models/index.js";
import { hashPassword, needsRehash, verifyAgainstDummy, verifyPassword } from "../services/passwords.js";
import { fail } from "../utils/ApiError.js";
import { endSessionsOf } from "../services/sessions.js";
import { PASSWORD_MESSAGE, isStrongPassword, normalizeEmail } from "../utils/validators.js";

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

  if (needsRehash(user.password_hash)) { // moves older bcrypt hashes to scrypt; never blocks the sign-in if it fails
    try {
      user.password_hash = await hashPassword(password);
      await user.save();
    } catch (error) {
      console.error("[auth] could not upgrade the password hash:", error);
    }
  }

  await regenerate(req); // a fresh session id on every sign-in (prevents session fixation)
  req.session.userId = user.user_id;
  req.session.startedAt = Date.now(); // absolute limit: see loadUser
  await save(req);
  res.json({ user: user.toPublic() });
});

/** GET /api/auth/contact → { email } — where a person who forgot their password writes to (public: it is shown on the sign-in page). */
router.get("/contact", async (_req, res) => {
  let email = env.supportEmail;
  if (!email) email = (await User.findOne({ role: "Administrator", account_status: "Approved" }).sort({ user_id: 1 }).select("email").lean())?.email ?? "";
  res.json({ email });
});

/** GET /api/auth/me → { user } or 401 (used when the page loads to re-open a session). */
router.get("/me", requireUser(), (req, res) => res.json({ user: req.user.toPublic() }));

/**
 * POST /api/auth/change-password  { current_password, new_password } → { user }
 * Used for the first sign-in after an administrator created the account or reset the password (must_change_password),
 * and works for anybody who knows their current password. All other sign-ins of the person end; this one continues.
 */
router.post("/change-password", requireUser(), passwordChangeLimiter(), async (req, res) => {
  const current = typeof req.body?.current_password === "string" ? req.body.current_password.slice(0, 200) : "";
  const next = typeof req.body?.new_password === "string" ? req.body.new_password : "";

  const user = await User.findOne({ user_id: req.user.user_id }).select("+password_hash");
  if (!user || !(await verifyPassword(current, user.password_hash))) fail("The current password is not correct.", 403, "wrong_password");
  if (!isStrongPassword(next)) fail(PASSWORD_MESSAGE, 422);
  if (next === current) fail("Choose a new password that is different from the current one.", 422, "same_password");

  user.password_hash = await hashPassword(next);
  user.must_change_password = false;
  user.password_changed_at = new Date();
  await user.save();

  await endSessionsOf(user.user_id); // old sign-ins (and anyone who learned the temporary password) are signed out
  await regenerate(req);
  req.session.userId = user.user_id;
  req.session.startedAt = Date.now();
  await save(req);
  res.json({ user: user.toPublic() });
});

/** POST /api/auth/logout → 204 */
router.post("/logout", async (req, res) => {
  if (req.session) await destroy(req);
  res.clearCookie(SESSION_COOKIE);
  res.status(204).end();
});

export default router;
