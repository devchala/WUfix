/** Small HTML builders reused by several views. */
import { esc } from "../utils/dom.js";

export const statusBadge = (status) =>
  `<span class="status status-${String(status).toLowerCase().replace(/\s+/g, "-")}">${esc(status)}</span>`;

export const empty = (icon, title, description) =>
  `<div class="empty-state"><i class="bi ${icon}"></i><h5 class="mt-3">${title}</h5><p>${description}</p></div>`;

export const pageHeading = (title, subtitle, action = "") =>
  `<div class="page-heading">
     <div><h1>${title}</h1>${subtitle ? `<p class="muted mb-0 mt-1">${subtitle}</p>` : ""}</div>${action}
   </div>`;

export const statCard = (label, value, icon, tone = "blue") =>
  `<div class="card stat-card">
     <div class="stat-icon bg-${tone}-subtle text-${tone}"><i class="bi ${icon}"></i></div>
     <div><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>
   </div>`;

/** Clickable dashboard metric; `statuses` is a "|"-separated list used to filter the requests page. */
export const dashboardStatCard = (label, value, icon, tone, statuses = "") =>
  `<div class="col-6">
     <button type="button" class="card stat-card dashboard-stat-card" data-dashboard-card
             data-dashboard-statuses="${statuses}" aria-label="View ${label} requests">
       <span class="stat-icon bg-${tone}-subtle text-${tone}"><i class="bi ${icon}"></i></span>
       <span class="text-start">
         <span class="stat-value d-block">${value}</span><span class="stat-label">${label}</span>
       </span>
       <span class="dashboard-stat-arrow"><i class="bi bi-arrow-up-right"></i></span>
     </button>
   </div>`;

export const dataTable = (headers, rows) =>
  `<div class="card"><div class="table-responsive">
     <table class="table table-hover mb-0">
       <thead><tr>${headers.map((h) => `<th class="px-3 py-3">${h}</th>`).join("")}</tr></thead>
       <tbody>${rows || ""}</tbody>
     </table>
   </div></div>`;

/** Table rows for maintenance requests. data-* attributes power client-side filtering. */
export const requestRows = (items, { showReporter = false, showPhotos = false } = {}) =>
  items
    .map(
      (r) => `<tr data-status="${esc(r.status)}" data-priority="${esc(r.priority)}">
        <td class="px-3 fw-bold">${esc(r.request_reference)}${
          showPhotos && r.image_count
            ? `<span class="photo-chip" title="${r.image_count} photo${r.image_count > 1 ? "s" : ""} attached by the reporter"><i class="bi bi-paperclip" aria-hidden="true"></i>${r.image_count}<span class="visually-hidden"> photos attached</span></span>`
            : ""
        }</td>
        ${showReporter ? `<td>${esc(r.reporter)}</td>` : ""}
        <td>${esc(r.category)}</td>
        <td>${esc(r.location)}</td>
        <td>${esc(r.priority)}</td>
        <td>${statusBadge(r.status)}</td>
        <td>${esc(r.technician || "—")}</td>
        <td><button class="btn btn-sm btn-light border" data-action="request-detail" data-id="${r.request_id}">View</button></td>
      </tr>`,
    )
    .join("");

export const optionList = (values, selected = "") =>
  values.map((v) => `<option ${v === selected ? "selected" : ""}>${esc(v)}</option>`).join("");
