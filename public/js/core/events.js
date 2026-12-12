/** One delegated click listener for the whole app. */
import { togglePasswordVisibility } from "../features/shared/password-ui.js";
import { useLiveLocation } from "../features/requests/location.js";
import { applyStatusFilter } from "../features/requests/filters.js";
import { guardUnsaved } from "../features/requests/draft.js";
import { actions } from "./actions.js";
import { render, showPublic } from "./router.js";
import { session } from "./state.js";
import { $ } from "../utils/dom.js";

const closeSidebar = () => $("#sidebar")?.classList.remove("show");

async function onClick(event) {
  const target = event.target;

  // Mobile navigation drawer
  if (target.closest("#menuToggle")) return $("#sidebar")?.classList.toggle("show");
  if ($("#sidebar")?.classList.contains("show") && !target.closest("#sidebar")) closeSidebar();

  // Landing page: smooth-scroll to a section without touching the URL hash
  const scrollLink = target.closest("[data-scroll]");
  if (scrollLink) {
    event.preventDefault();
    return document.getElementById(scrollLink.dataset.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Dashboard metric cards open the requests list pre-filtered by status
  const card = target.closest("[data-dashboard-card]");
  if (card) {
    await render("requests");
    return applyStatusFilter((card.dataset.dashboardStatuses || "").split("|").filter(Boolean));
  }

  // Brand link
  if (target.closest("[data-home]")) {
    event.preventDefault();
    return guardUnsaved(() => (session.user ? render("dashboard") : showPublic("home")));
  }

  // Sidebar / top-bar navigation (asks about unsaved drafts first)
  const pageLink = target.closest("[data-page]");
  if (pageLink) {
    event.preventDefault();
    closeSidebar();
    return guardUnsaved(() => render(pageLink.dataset.page));
  }

  // Public screens: Home / Sign in / Create account
  const authLink = target.closest("[data-auth]");
  if (authLink) {
    event.preventDefault();
    return showPublic(authLink.dataset.auth);
  }

  // Show/hide password buttons (sign in, register, technician forms, modals)
  const eye = target.closest("[data-toggle-password]");
  if (eye) return togglePasswordVisibility(eye);

  if (target.closest("#useLiveLocation")) return useLiveLocation();

  // Buttons with data-action="name" → core/actions.js
  const actionEl = target.closest("[data-action]");
  if (actionEl) actions[actionEl.dataset.action]?.(actionEl.dataset.id, actionEl);
}

export function initEvents() {
  document.addEventListener("click", onClick);
}
