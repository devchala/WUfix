import { api } from "../services/api.js";
import { OFFICER_ROLE, REQUEST_STATUSES, isReporter } from "../config/constants.js";
import { dashboardStatCard, dataTable, empty, optionList, requestRows, statusBadge } from "../components/ui-parts.js";
import { welcomeBanner } from "../components/welcome.js";
import { esc } from "../utils/dom.js";
import { formatDateTime } from "../utils/format.js";

export async function dashboard(user) {
  const [requests, pending] = await Promise.all([
    api.listRequests(),
    user.role === "Administrator" ? api.countPendingRegistrations().then((r) => r.count).catch(() => 0) : 0,
  ]);
  const isAdmin = user.role === "Administrator";
  const isTech = user.role === "Technician";
  const isMgmt = user.role === "Management";

  // The server already limits the list to what this person may see (administrator: completed work only; a student also gets followed reports).
  const shown = isTech ? requests.filter((r) => r.technician_id === user.user_id) : requests;

  const heading = isAdmin ? "Administrator Dashboard"
    : isTech ? "Technician Dashboard"
    : isMgmt ? "Management Dashboard"
    : `${user.role} Dashboard`;

  const intro = ""; // the welcome banner needs no sentence under the greeting

  const newRequestButton = isReporter(user.role)
    ? `<button class="btn btn-light welcome-btn" data-action="new-request"><i class="bi bi-plus-lg me-1"></i>New Request</button>`
    : "";

  const count = (...statuses) => shown.filter((r) => statuses.includes(r.status)).length;
  const recent = shown.slice().sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));

  const activity = recent.slice(0, 5).map((r) => `
    <button type="button" class="activity-item text-start" data-action="request-detail" data-id="${r.request_id}"
            data-status="${esc(r.status)}" aria-label="Open ${esc(r.request_reference)} details">
      <span class="activity-dot"></span>
      <span class="flex-grow-1">
        <strong>${esc(r.request_reference)}</strong>
        <span class="d-block small muted">${esc(r.category)} · ${esc(r.location)}</span>
      </span>
      <span class="text-end">${statusBadge(r.status)}<small class="d-block muted mt-1">${esc(formatDateTime(r.updated_at))}</small></span>
      <i class="bi bi-chevron-right ms-2"></i>
    </button>`).join("");

  const showReporter = isAdmin || isMgmt || user.role === OFFICER_ROLE;

  return `
    ${welcomeBanner(user, heading, intro, newRequestButton)}

    <div class="row g-3 mb-4">
      ${isAdmin ? `
        ${dashboardStatCard("Completed reports", shown.length, "bi-clipboard2-check", "primary")}
        ${dashboardStatCard("Resolved", count("Resolved"), "bi-tools", "success", "Resolved")}
        ${dashboardStatCard("Closed", count("Closed"), "bi-check2-circle", "info", "Closed")}
        ${dashboardStatCard("Registrations waiting", pending, "bi-person-exclamation", "warning")}` : `
        ${dashboardStatCard("Total requests", shown.length, "bi-clipboard2-check", "primary")}
        ${dashboardStatCard("In progress", count("In Progress"), "bi-tools", "success", "In Progress")}
        ${dashboardStatCard("Awaiting review", count("Submitted", "Under Review"), "bi-hourglass-split", "warning", "Submitted|Under Review")}
        ${dashboardStatCard("Resolved", count("Resolved", "Closed"), "bi-check2-circle", "info", "Resolved|Closed")}`}
    </div>

    ${pending ? `<div class="review-banner mb-3" role="status">
      <i class="bi bi-person-exclamation"></i>
      <div class="flex-grow-1"><strong>${pending} registration${pending > 1 ? "s are" : " is"} waiting for your review.</strong></div>
      <button class="btn btn-sm btn-primary" data-page="registrations">Review now</button>
    </div>` : ""}

    ${isMgmt ? `<div class="readonly-banner mb-3"><i class="bi bi-eye me-2"></i>Read-only view.</div>` : ""}

    <div class="card mb-4">
      <div class="card-header d-flex justify-content-between align-items-center">
        <div class="fw-bold">Activity feed</div>
        <div class="d-flex align-items-center gap-2">
          <select class="form-select form-select-sm activity-filter" id="activityStatusFilter" aria-label="Filter activity by status">
            <option value="">All activity</option>${optionList(REQUEST_STATUSES)}
          </select>
          <button class="btn btn-sm btn-outline-secondary" id="activityRefresh"><i class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
        </div>
      </div>
      <div class="activity-feed" id="activityFeed">
        ${shown.length ? activity : empty("bi-activity", "No recent activity", "Activity will appear when requests are submitted or updated.")}
      </div>
    </div>

    <div class="card">
      <div class="card-header d-flex justify-content-between align-items-center">
        <div class="fw-bold">${isAdmin ? "Recent completed reports" : "Recent maintenance requests"}</div>
        <button class="btn btn-sm btn-outline-primary" data-page="requests">View all</button>
      </div>
      ${shown.length
        ? dataTable(
            ["Reference", ...(showReporter ? ["Submitted by"] : []), "Category", "Location", "Priority", "Status", "Technician", ""],
            requestRows(shown.slice(0, 6), { showReporter, showPhotos: !isMgmt && !isAdmin }),
          )
        : empty("bi-inbox", "No requests yet", "New maintenance requests will appear here.")}
    </div>`;
}
