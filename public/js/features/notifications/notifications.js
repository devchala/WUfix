/** Notifications page behaviour: mark read in place, mark all, filter tabs and open the related item. */
import { api } from "../../services/api.js";
import { render, showRequestDetail } from "../../core/router.js";
import { initVisibilityRefresh, refreshBadges } from "../../core/shell.js";
import { session } from "../../core/state.js";
import { $, $$ } from "../../utils/dom.js";
import { initAudioUnlock } from "../../utils/beep.js";
import { toast } from "../../utils/ui.js";

/** Called once at start-up. */
export function initNotifications() {
  initVisibilityRefresh();
  initAudioUnlock();
  // A new notification arrived while the notifications page is open: show it without a manual refresh.
  document.addEventListener("wufix:notifications-changed", () => {
    if (session.user && session.page === "notifications") render("notifications");
  });
}

/** Keeps the tab counts, "Mark all" button and empty states in step with the list on screen. */
function syncNotificationList() {
  const items = $$("#notificationList .notification-item");
  const unread = items.filter((el) => el.dataset.read === "0").length;
  const set = (id, value) => { const el = $(id); if (el) el.textContent = value; };
  set("#notifAllCount", items.length);
  set("#notifUnreadCount", unread);
  const markAll = $("#markAllRead");
  if (markAll) markAll.disabled = unread === 0;

  const onlyUnread = session.notifFilter === "unread";
  items.forEach((el) => { el.hidden = onlyUnread && el.dataset.read !== "0"; });
  const empty = $("#notifUnreadEmpty");
  if (empty) empty.hidden = !(onlyUnread && items.length && unread === 0);
}

export function wireNotifications() {
  if ($("#notificationList")) syncNotificationList();
}

export function setNotificationFilter(filter) {
  session.notifFilter = filter === "unread" ? "unread" : "all";
  $$('[data-action="notification-filter"]').forEach((button) => {
    const active = button.dataset.id === session.notifFilter;
    button.classList.toggle("btn-primary", active);
    button.classList.toggle("btn-outline-secondary", !active);
    button.setAttribute("aria-pressed", String(active));
  });
  syncNotificationList();
}

/** Marks one notification as read without re-rendering the page. */
export async function markNotificationRead(id) {
  try {
    await api.markNotificationRead(Number(id));
  } catch (error) {
    return toast(error?.message || "Could not update the notification.", "danger");
  }
  const item = $(`.notification-item[data-notification="${id}"]`);
  if (item) {
    item.dataset.read = "1";
    item.classList.remove("unread");
    item.querySelector(".notif-read")?.remove();
    item.querySelector(".notif-dot")?.remove();
    syncNotificationList();
  }
  refreshBadges();
}

export async function markAllNotificationsRead() {
  try {
    await api.markAllNotificationsRead();
  } catch (error) {
    return toast(error?.message || "Could not update the notifications.", "danger");
  }
  $$("#notificationList .notification-item").forEach((item) => {
    item.dataset.read = "1";
    item.classList.remove("unread");
    item.querySelector(".notif-read")?.remove();
    item.querySelector(".notif-dot")?.remove();
  });
  syncNotificationList();
  refreshBadges();
  toast("All notifications marked as read.");
}

/** Clicking a notification marks it read and opens whatever it is about. */
export function openNotification(id, element) {
  const { request, type } = element.dataset;
  if (element.closest(".notification-item")?.dataset.read === "0") markNotificationRead(id);
  if (request) return showRequestDetail(request);
  if (type === "registration_pending") return render("registrations");
}
