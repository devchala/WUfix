/**
 * Sign in with Gmail + password. Every role (Student, Staff, Administrator, Technician, Management) uses this form.
 * The demo-accounts panel only fills the fields — it never signs anyone in without a password.
 */
import { SHOW_DEMO_CREDENTIALS } from "../../config/constants.js";
import { render } from "../../core/router.js";
import { refreshBadges } from "../../core/shell.js";
import { session } from "../../core/state.js";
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

  await render("dashboard");
  const { unread } = await refreshBadges();
  if (unread) toast(`You have ${unread} unread notification${unread > 1 ? "s" : ""}.`, "info");
}

/** Demo-only list of Gmail + password pairs; clicking one fills the form. */
async function showDemoAccounts(form) {
  const panel = $("#demoAccounts");
  const { demoAccounts, pendingDemoAccount } = await import("../../data/demo-accounts.js");
  if (!panel) return;

  panel.innerHTML = `
    <div class="d-flex align-items-center justify-content-between mb-1">
      <h3 class="demo-title" id="demoAccountsTitle"><i class="bi bi-key me-1"></i>Demo accounts</h3>
      <span class="badge text-bg-light border">Demo only</span>
    </div>
    <p class="small muted mb-2">Choose an account to fill the form, then press <strong>Sign in</strong>.</p>
    <div class="demo-list">
      ${demoAccounts.map((a, i) => `
        <button type="button" class="demo-account" data-fill-demo="${i}" aria-pressed="false">
          <span class="demo-ico"><i class="bi bi-${esc(a.icon)}"></i></span>
          <span class="demo-meta"><strong>${esc(a.role)}</strong><small>${esc(a.email)}</small></span>
          <code class="demo-pass">${esc(a.password)}</code>
        </button>`).join("")}
    </div>
    <details class="demo-more small mt-2">
      <summary>Want to try the approval flow?</summary>
      <p class="mb-0 mt-2">Register a new account, or sign in as <code>${esc(pendingDemoAccount.email)}</code> with <code>${esc(pendingDemoAccount.password)}</code>
      before the Administrator approves ${esc(pendingDemoAccount.name)}. Approve him from <em>Registration Review</em>, then try again.</p>
    </details>`;
  panel.hidden = false;

  panel.addEventListener("click", (event) => {
    const button = event.target.closest("[data-fill-demo]");
    if (!button) return;
    const account = demoAccounts[Number(button.dataset.fillDemo)];
    form.elements.email.value = account.email;
    form.elements.password.value = account.password;
    $$("[data-fill-demo]", panel).forEach((b) => {
      b.classList.toggle("active", b === button);
      b.setAttribute("aria-pressed", String(b === button));
    });
    clearLoginAlert();
    $("#loginSubmit").focus();
  });
}

export function wireLoginForm() {
  const form = $("#loginForm");
  if (!form) return;
  form.addEventListener("submit", submitLogin);
  form.addEventListener("input", clearLoginAlert);
  if (SHOW_DEMO_CREDENTIALS) showDemoAccounts(form);
  if (matchMedia("(pointer: fine)").matches) form.elements.email.focus(); // avoid popping the keyboard on phones
}
