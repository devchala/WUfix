import { CSRF_HEADER_VALUE } from "../config/constants.js";
import { env } from "../config/env.js";
import { fail } from "../utils/ApiError.js";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF protection for every state-changing /api call:
 *  1. the request must carry the custom header  X-Requested-With: WUfix  (a page on another website cannot
 *     add a custom header without our permission, and this server sends no CORS permission), and
 *  2. when the browser sends an Origin, it must be this very site.
 * Together with SameSite=Lax cookies this stops forged requests without any token handling in the page.
 */
export function csrfGuard(req, _res, next) {
  if (SAFE.has(req.method)) return next();
  if (req.get("x-requested-with") !== CSRF_HEADER_VALUE) fail("The request was refused (missing security header).", 403, "csrf");
  const origin = req.get("origin");
  if (origin && origin !== "null") {
    let host = "";
    try { host = new URL(origin).host; } catch { /* invalid Origin */ }
    const trusted = env.allowedOrigins.includes(origin.replace(/\/+$/, "").toLowerCase());
    if (host !== req.get("host") && !trusted) fail("The request was refused (unexpected origin).", 403, "csrf");
  } else if (origin === "null") {
    fail("The request was refused (unexpected origin).", 403, "csrf");
  }
  next();
}
