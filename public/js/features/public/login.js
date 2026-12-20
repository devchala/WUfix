/**
 * Sign in with Gmail + password. Every role (Student, Student Services Officer, Administrator, Technician, Management) uses this form.
 */
import { render, showPasswordChange } from "../../core/router.js";
import { refreshBadges } from "../../core/shell.js";
import { session } from "../../core/state.js";
import { api } from "../../services/api.js";
import { auth } from "../../services/auth.js";
import { $, $$, esc } from "../../utils/dom.js";
import { toast } from "../../utils/ui.js";

const ALERT_ICONS = { danger: "bi-exclamation-octagon", warning: "bi-hourglass-split", info: "bi-info-circle", success: "bi-check-circle" };

/** Shows a message above the form (also used after registering or when a session expires). */
export function showLoginAlert(message, tone = "danger") {
  const box = $("#loginAlert");
  if (!box) return;
  box.className = `alert alert-${tone} login-alert d-flex gap-2 align-items-start`;
  $("#loginAlertIcon").className = `bi ${ALERT_ICONS[tone] || ALERT_ICONS.info} mt-1`;
  $("#loginAlertText").textContent = message;
  box.hidden = false;
}
const clearLoginAlert = () => { const box = $("#loginAlert"); if (box) box.hidden = true; };

function setBusy(busy) {
  const button = $("#loginSubmit");
  if (!button) return;
  button.disabled = busy;
  button.querySelector(".btn-label").textContent = busy ? "Signing in…" : "Sign in";
  button.querySelector(".btn-arrow").className = busy ? "spinner-border spinner-border-sm ms-2 btn-arrow" : "bi bi-arrow-right ms-1 btn-arrow";
}

async function submitLogin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;

  if (!email || !password) {
    showLoginAlert("Enter both your Gmail and your password.", "warning");
    return (email ? form.elements.password : form.elements.email).focus();
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showLoginAlert("That does not look like a valid Gmail address.", "warning");
    return form.elements.email.focus();
  }

  clearLoginAlert();
  setBusy(true);
  try {
    session.user = await auth.login(email, password);
  } catch (error) {
    setBusy(false);
    form.elements.password.value = "";
    showLoginAlert(error?.message || "Sign in failed. Please try again.", error?.code === "account_pending" ? "warning" : "danger");
    form.elements.password.focus();
    return;
  }

  if (session.user.must_change_password) return showPasswordChange(); // password chosen by the administrator: set your own first

  await render("dashboard");
  const { unread } = await refreshBadges();
  if (unread) toast(`You have ${unread} unread notification${unread > 1 ? "s" : ""}.`, "info");
}

/** "Forgot password?" opens the person's mail app with a ready message to the administrator (address from the server). */
async function wireForgotPassword(form) {
  const links = $$("[data-forgot]");
  let admin = "";
  try {
    admin = (await api.getContact()).email || "";
  } catch {
    admin = "";
  }
  const build = () => {
    const mine = form.elements.email.value.trim();
    const body = `Hello Administrator,\n\nI forgot my WUfix password. Please reset it for me.\n\nMy Gmail: ${mine || "(write your Gmail here)"}\nMy name: \n\nThank you.`;
    return `mailto:${admin}?subject=${encodeURIComponent("WUfix password reset request")}&body=${encodeURIComponent(body)}`;
  };
  if (!admin) { // no address known: keep the plain instruction, hide the links
    links.forEach((a) => a.replaceWith(Object.assign(document.createElement("span"), { textContent: a.textContent })));
    return;
  }
  const update = () => links.forEach((a) => { a.href = build(); });
  update();
  form.elements.email.addEventListener("input", update);
}

export function wireLoginForm() {
  const form = $("#loginForm");
  if (!form) return;
  form.addEventListener("submit", submitLogin);
  form.addEventListener("input", clearLoginAlert);
  wireForgotPassword(form);
  if (matchMedia("(pointer: fine)").matches) form.elements.email.focus(); // avoid popping the keyboard on phones
}
