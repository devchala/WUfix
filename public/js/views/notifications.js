import { api } from "../services/api.js";
import { session } from "../core/state.js";
import { empty, pageHeading } from "../components/ui-parts.js";
import { esc } from "../utils/dom.js";
import { formatDateTime, timeAgo } from "../utils/format.js";

/** [icon, colour tone] for every notification type the server can create. */
const TYPE_STYLE = {
  request_submitted: ["bi-inbox-fill", "blue"],
  request_assigned: ["bi-person-check-fill", "purple"],
  request_unassigned: ["bi-arrow-left-right", "gray"],
  request_updated: ["bi-flag-fill", "amber"],
  status_changed: ["bi-arrow-repeat", "teal"],
  request_resolved: ["bi-check-circle-fill", "green"],
  request_closed: ["bi-check2-all", "gray"],
  registration_pending: ["bi-person-plus-fill", "amber"],
};

const item = (n) => {
  const [icon, tone] = TYPE_STYLE[n.type] || ["bi-bell-fill", "blue"];
  return `
    <div class="notification-item ${n.is_read ? "" : "unread"}" data-notification="${n.notification_id}" data-read="${n.is_read ? 1 : 0}">
      <button type="button" class="notification-open" data-action="open-notification" data-id="${n.notification_id}"
              data-request="${n.request_id ?? ""}" data-type="${esc(n.type)}">
        <span class="notif-icon tone-${tone}"><i class="bi ${icon}" aria-hidden="true"></i></span>
        <span class="notif-text">
          <span class="notif-message">${esc(n.message)}</span>
          <small class="muted" title="${esc(formatDateTime(n.created_at))}">${esc(timeAgo(n.created_at))}</small>
        </span>
        ${n.is_read ? "" : `<span class="notif-dot" aria-label="Unread"></span>`}
      </button>
      ${n.is_read ? "" : `<button type="button" class="btn btn-sm btn-light notif-read" data-action="read-notification" data-id="${n.notification_id}">Mark read</button>`}
    </div>`;
};

export async function notificationsView() {
  const items = await api.listNotifications(); // only this user's own notifications
  const unread = items.filter((n) => !n.is_read).length;
  const filter = session.notifFilter === "unread" ? "unread" : "all";

  const tab = (key, label, count) =>
    `<button type="button" class="btn btn-sm ${filter === key ? "btn-primary" : "btn-outline-secondary"}" data-action="notification-filter" data-id="${key}" aria-pressed="${filter === key}">
       ${label} <span class="badge text-bg-light ms-1" id="notif${key === "all" ? "All" : "Unread"}Count">${count}</span>
     </button>`;

  const controls = `
    <div class="btn-group" role="group" aria-label="Filter notifications">${tab("all", "All", items.length)}${tab("unread", "Unread", unread)}</div>
    <button type="button" class="btn btn-sm btn-outline-primary" id="markAllRead" data-action="read-all-notifications" ${unread ? "" : "disabled"}>
      <i class="bi bi-check2-all me-1"></i>Mark all as read
    </button>`;

  return `
    ${pageHeading("Notifications", "Assignments, progress updates and registrations that need your attention.")}
    <div class="notif-toolbar mb-3">${controls}</div>
    <div class="card notification-list" id="notificationList">
      ${items.length ? items.map(item).join("") : empty("bi-bell", "You're all caught up", "New notifications will appear here.")}
      <div id="notifUnreadEmpty" hidden>${empty("bi-check2-circle", "No unread notifications", "You have read everything. Nice work.")}</div>
    </div>`;
}
