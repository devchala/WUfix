/** Authenticated workspace shell: sidebar, top bar, notification badges and polling. */
import { avatarMarkup } from "../components/avatar.js";
import { NOTIFICATION_POLL_MS } from "../config/constants.js";
import { beepOnce } from "../utils/beep.js";
import { startIdleGuard } from "../features/shared/idle-guard.js";
import { roleMenus } from "../config/role-menus.js";
import { api } from "../services/api.js";
import { session } from "./state.js";
import { fill, loadTemplate } from "./templates.js";
import { $, $$, esc } from "../utils/dom.js";
import { toast } from "../utils/ui.js";

function navigationMarkup(role) {
  let lastGroup = "";
  return (roleMenus[role] || roleMenus.Student)
    .map(([group, key, icon, label]) => {
      const heading = group !== lastGroup ? `<div class="nav-label">${group}</div>` : "";
      lastGroup = group;
      return `${heading}<a href="#${key}" class="side-link" data-page="${key}"><i class="bi bi-${icon}"></i><span>${label}</span><span class="nav-badge" data-badge="${key}" hidden></span></a>`;
    })
    .join("");
}

/** Builds the shell once per signed-in user; afterwards only the active link changes. */
export async function ensureShell() {
  const user = session.user;
  const identity = `${user.user_id}:${user.role}`;
  const sidebar = $("#sidebar");

  if (!sidebar || sidebar.dataset.identity !== identity) {
    const template = await loadTemplate("app-shell.html");
    $("#app").innerHTML = fill(template, {
      AVATAR: avatarMarkup(user),
      FULL_NAME: esc(user.full_name),
      ROLE: esc(user.role),
      NAVIGATION: navigationMarkup(user.role),
    });
    $("#sidebar").dataset.identity = identity;
    startNotificationPolling();
    startIdleGuard();
  }
  setActiveNav(session.page);
}

export const setActiveNav = (page) =>
  $$(".side-link[data-page]").forEach((link) => link.classList.toggle("active", link.dataset.page === page));

/* ---- Badges ----------------------------------------------------------------- */

function setNavBadge(page, count) {
  const badge = $(`.nav-badge[data-badge="${page}"]`);
  if (!badge) return;
  badge.textContent = count > 99 ? "99+" : String(count);
  badge.hidden = count === 0;
}

function setBellBadge(unread) {
  const badge = $("#notifCount");
  if (!badge) return;
  badge.textContent = unread > 9 ? "9+" : String(unread);
  badge.hidden = unread === 0;
  badge.setAttribute("aria-label", `${unread} unread notifications`);
  $("#notifBell")?.setAttribute("aria-label", unread ? `Notifications (${unread} unread)` : "Notifications");
}

let knownIds = null; // ids already seen, so only genuinely new ones raise a toast

/**
 * Re-reads the signed-in user's notifications (and, for administrators, the pending registrations)
 * and updates the bell, the sidebar badges and — when `announce` is set — shows a toast for new ones.
 * Always the *current user's own* notifications: administrators no longer see everybody's.
 */
export async function refreshBadges({ announce = false } = {}) {
  const user = session.user;
  if (!user || !$("#notifCount")) return { unread: 0 };

  const [items, pending] = await Promise.all([
    api.listNotifications().catch(() => null),
    user.role === "Administrator" ? api.countPendingRegistrations().then((r) => r.count).catch(() => null) : null,
  ]);
  if (!session.user || session.user.user_id !== user.user_id || !$("#notifCount")) return { unread: 0 }; // signed out or switched meanwhile

  let unreadCount = 0;
  if (items) {
    const unread = items.filter((n) => !n.is_read);
    unreadCount = unread.length;
    if (announce && knownIds) {
      const fresh = unread.filter((n) => !knownIds.has(n.notification_id));
      if (fresh.length) {
        beepOnce(); // one 1-second beep per arrival, whatever the role
        toast(fresh.length === 1 ? fresh[0].message : `You have ${fresh.length} new notifications.`, "info");
        document.dispatchEvent(new CustomEvent("wufix:notifications-changed"));
      }
    }
    knownIds = new Set(items.map((n) => n.notification_id));
    setBellBadge(unreadCount);
    setNavBadge("notifications", unreadCount);
  }
  if (pending !== null) {
    setNavBadge("registrations", pending);
    document.dispatchEvent(new CustomEvent("wufix:pending-registrations", { detail: { count: pending } }));
  }
  return { unread: unreadCount, pending };
}

/** Kept for existing callers. */
export const updateNotificationBadge = () => refreshBadges();

/* ---- Polling ---------------------------------------------------------------- */

let timer = null;

export function startNotificationPolling() {
  stopNotificationPolling();
  knownIds = null;
  refreshBadges(); // first read only seeds `knownIds` — no toast for what was already there
  timer = setInterval(() => { if (!document.hidden) refreshBadges({ announce: true }); }, NOTIFICATION_POLL_MS);
}

export function stopNotificationPolling() {
  clearInterval(timer);
  timer = null;
  knownIds = null;
}

/** Refresh straight away when the person comes back to the tab. */
export function initVisibilityRefresh() {
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && session.user) refreshBadges({ announce: true });
  });
}
