import { env } from "../config/env.js";
import { User } from "../models/index.js";
import { fail } from "../utils/ApiError.js";

/**
 * Identity ALWAYS comes from the server-side session, never from anything the browser sends.
 * The account is re-read on every request, so a suspended person is locked out immediately.
 */
export async function loadUser(req, _res, next) {
  const userId = req.session?.userId;
  if (userId === undefined || userId === null) return next();
  // A sign-in never lasts longer than SESSION_HOURS, however active the person is (a stolen or forgotten session cannot live forever).
  if (req.session.startedAt && Date.now() - req.session.startedAt > env.sessionHours * 3600 * 1000) {
    await new Promise((resolve) => req.session.destroy(resolve));
    req._sessionExpired = true;
    return next();
  }
  const user = await User.findOne({ user_id: Number(userId) });
  if (user && user.account_status === "Approved") {
    req.user = user;
    return next();
  }
  await new Promise((resolve) => req.session.destroy(resolve)); // stale session: the account is gone or no longer approved
  next();
}

/** Route guard: signed in, and (optionally) one of the given roles. */
export const requireUser = (...roles) => (req, _res, next) => {
  if (!req.user && req._sessionExpired) fail("Your session expired for your security. Please sign in again.", 401, "unauthenticated");
  if (!req.user) fail("Please sign in to continue.", 401, "unauthenticated");
  if (roles.length && !roles.includes(req.user.role)) fail("You do not have permission to do that.", 403, "forbidden");
  next();
};

/** Pages that stay open while a person still has to replace the password an administrator gave them. */
const OPEN_WHILE_CHANGING_PASSWORD = new Set(["/auth/change-password", "/auth/logout", "/auth/me"]);

/**
 * A person whose password was chosen by an administrator (new student/technician account, or a reset) must set their own
 * before anything else works. Enforced on the SERVER for every API call, so hiding the screen in the browser is not the only guard.
 */
export function requirePasswordChange(req, _res, next) {
  if (req.user?.must_change_password && !OPEN_WHILE_CHANGING_PASSWORD.has(req.path)) {
    fail("Please set your own new password before continuing.", 403, "password_change_required");
  }
  next();
}
