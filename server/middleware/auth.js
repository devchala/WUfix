import { User } from "../models/index.js";
import { fail } from "../utils/ApiError.js";

/**
 * Identity ALWAYS comes from the server-side session, never from anything the browser sends.
 * The account is re-read on every request, so a suspended person is locked out immediately.
 */
export async function loadUser(req, _res, next) {
  const userId = req.session?.userId;
  if (userId === undefined || userId === null) return next();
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
  if (!req.user) fail("Please sign in to continue.", 401, "unauthenticated");
  if (roles.length && !roles.includes(req.user.role)) fail("You do not have permission to do that.", 403, "forbidden");
  next();
};
