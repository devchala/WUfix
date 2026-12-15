/**
 * Navigation. Two worlds share one URL hash:
 *  - signed out: #home (landing), #login, #register
 *  - signed in:  #dashboard, #requests, … and #request/<id> for a request's details
 */
import { canAccess } from "../config/role-menus.js";
import { guardUnsaved, isRequestFormDirty } from "../features/requests/draft.js";
import { PUBLIC_PAGES, renderPublicPage } from "../features/public/pages.js";
import { requestDetail, pages } from "../views/index.js";
import { showLoginAlert } from "../features/public/login.js";
import { resetClientSession } from "../features/public/logout.js";
import { auth } from "../services/auth.js";
import { ensureShell, refreshBadges, setActiveNav } from "./shell.js";
import { session } from "./state.js";
import { wirePage } from "./page-wiring.js";
import { $ } from "../utils/dom.js";
import { empty } from "../components/ui-parts.js";
import { toast } from "../utils/ui.js";

const SPINNER = `<div class="text-center py-5"><div class="spinner-border text-primary"></div></div>`;
let renderToken = 0; // lets a newer navigation cancel an older one that is still loading

/** Updates the address bar: mode = "push" | "replace" | "none". */
function setHash(hash, mode) {
  if (mode === "none" || location.hash === `#${hash}`) return;
  history[mode === "replace" ? "replaceState" : "pushState"]({ page: hash }, "", `#${hash}`);
}

/* ---- Signed-out screens ---------------------------------------------------- */

export async function showPublic(name = "home", { mode = "push" } = {}) {
  const page = PUBLIC_PAGES.includes(name) ? name : "home";
  session.page = page;
  document.body.classList.remove("app-mode");
  renderToken++;
  setHash(page, mode);
  await renderPublicPage(page);
}

/** Signed in, but still on the password an administrator chose: the only screen available is "set your own password". */
export async function showPasswordChange({ mode = "replace" } = {}) {
  session.page = "change-password";
  document.body.classList.remove("app-mode");
  renderToken++;
  setHash("change-password", mode);
  await renderPublicPage("change-password");
}

/* ---- Signed-in pages ------------------------------------------------------- */

export async function render(pageName = session.page, { history: mode = "push" } = {}) {
  if (!session.user) return showPublic("home");
  if (session.user.must_change_password) return showPasswordChange();

  const page = canAccess(session.user.role, pageName) ? pageName : "dashboard";
  const token = ++renderToken;
  session.page = page;
  session.selectedFiles = []; // a page change always discards unattached-to-request photos
  session.formBaseline = "";
  setHash(page, mode);
  document.body.classList.add("app-mode");

  await ensureShell();
  const host = $("#pageContent");
  host.innerHTML = SPINNER;
  try {
    const html = await pages[page](session.user);
    if (token !== renderToken) return; // a newer navigation took over
    host.innerHTML = html;
    wirePage();
    refreshBadges();
    window.scrollTo({ top: 0 });
  } catch (error) {
    await handleLoadError(error, token, host);
  }
}

/** A signed-out server session ends the workspace; anything else shows a friendly retry message. */
async function handleLoadError(error, token, host) {
  console.error(error);
  if (error?.code === "password_change_required" && session.user) {
    session.user.must_change_password = true;
    return showPasswordChange();
  }
  if (error?.code === "unauthenticated") {
    auth.clear();
    resetClientSession();
    await showPublic("login", { mode: "replace" });
    return showLoginAlert("Your session has ended. Please sign in again.", "warning");
  }
  if (token === renderToken && host) host.innerHTML = empty("bi-exclamation-triangle", "Something went wrong", "Please try again in a moment.");
  toast("This page could not be loaded.", "danger");
}

export async function showRequestDetail(id, { push = true } = {}) {
  if (session.user?.must_change_password) return showPasswordChange();
  const token = ++renderToken;
  session.page = "requests";
  await ensureShell();
  setActiveNav("requests");
  if (push) setHash(`request/${id}`, "push");
  const host = $("#pageContent");
  host.innerHTML = SPINNER;
  try {
    const html = await requestDetail(id, session.user);
    if (token !== renderToken) return;
    host.innerHTML = html;
    wirePage();
    refreshBadges();
    window.scrollTo({ top: 0 });
  } catch (error) {
    await handleLoadError(error, token, host);
  }
}

/* ---- Location handling ----------------------------------------------------- */

const currentHash = () => location.hash.slice(1);

/** Opens whatever the URL hash points to. */
async function openFromHash(mode) {
  const hash = currentHash();
  if (!session.user) return showPublic(hash, { mode });
  if (hash.startsWith("request/")) {
    session.page = "requests";
    return showRequestDetail(hash.split("/")[1], { push: false });
  }
  return render(hash || "dashboard", { history: mode });
}

export function renderInitial() {
  return openFromHash("replace");
}

export function initRouter() {
  window.addEventListener("popstate", async () => {
    // Browser back/forward while the request form has unsaved details: stay and ask first.
    if (session.user && session.page === "new-request" && isRequestFormDirty()) {
      const target = currentHash();
      history.pushState({ page: "new-request" }, "", "#new-request");
      await guardUnsaved(() => (target.startsWith("request/") ? showRequestDetail(target.split("/")[1]) : render(target || "dashboard")));
      return;
    }
    openFromHash("none");
  });
}
