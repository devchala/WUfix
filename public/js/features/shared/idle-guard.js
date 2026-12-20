/**
 * Automatic sign-out of an unattended session (a phone left on a desk, a shared computer).
 * After IDLE_LOGOUT_MS without a tap, click, key press or scroll a one-minute warning appears; if nobody answers, the person is signed out.
 * The server enforces its own limits too (idle timeout and a maximum session length), this guard just makes it visible and earlier.
 */
import { IDLE_LOGOUT_MS, IDLE_WARNING_MS } from "../../config/constants.js";
import { showPublic } from "../../core/router.js";
import { session } from "../../core/state.js";
import { api } from "../../services/api.js";
import { auth } from "../../services/auth.js";
import { hideModal, modal } from "../../utils/ui.js";
import { resetClientSession } from "../public/logout.js";
import { showLoginAlert } from "../public/login.js";

const EVENTS = ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"];
let warnTimer = null;
let expireTimer = null;
let tick = null;
let warning = false;
let lastReset = 0;

function clearTimers() {
  clearTimeout(warnTimer);
  clearTimeout(expireTimer);
  clearInterval(tick);
}

function schedule() {
  clearTimers();
  warnTimer = setTimeout(warn, IDLE_LOGOUT_MS - IDLE_WARNING_MS);
}

function onActivity() {
  if (warning || !session.user) return; // while the warning is open only its button keeps the session
  const now = Date.now();
  if (now - lastReset < 1000) return; // mousemove fires constantly: re-arm at most once a second
  lastReset = now;
  schedule();
}

function warn() {
  if (!session.user) return;
  warning = true;
  let left = Math.round(IDLE_WARNING_MS / 1000);
  modal(
    "Are you still there?",
    `<p class="mb-0">For your security you will be signed out in <strong id="idleCountdown">${left}</strong> seconds because there was no activity.</p>`,
    "<button class='btn btn-light' id='idleSignOut'>Sign out now</button><button class='btn btn-primary' id='idleStay'>Stay signed in</button>",
  );
  const stay = async () => {
    if (!warning) return;
    warning = false;
    clearTimers();
    hideModal();
    api.me().catch(() => {}); // refreshes the server-side session as well
    schedule();
  };
  document.getElementById("idleStay").onclick = stay;
  document.getElementById("idleSignOut").onclick = () => expire("You signed out.");
  document.getElementById("appModal")?.addEventListener("hidden.bs.modal", stay, { once: true }); // closing the dialog counts as "I am here"
  tick = setInterval(() => {
    left -= 1;
    const el = document.getElementById("idleCountdown");
    if (el) el.textContent = String(Math.max(left, 0));
  }, 1000);
  expireTimer = setTimeout(() => expire("You were signed out because you were inactive."), IDLE_WARNING_MS);
}

async function expire(message) {
  if (!session.user) return;
  warning = false;
  clearTimers();
  document.getElementById("appModal")?.removeEventListener("hidden.bs.modal", () => {});
  hideModal();
  await auth.logout().catch(() => {});
  resetClientSession();
  await showPublic("login", { mode: "replace" });
  showLoginAlert(message, "warning");
}

export function startIdleGuard() {
  stopIdleGuard();
  EVENTS.forEach((e) => document.addEventListener(e, onActivity, { passive: true }));
  schedule();
}

export function stopIdleGuard() {
  clearTimers();
  warning = false;
  EVENTS.forEach((e) => document.removeEventListener(e, onActivity));
}
