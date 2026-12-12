/** Client-side search, filter and sort for the requests list, the reports table and dashboard cards. */
import { PRIORITY_RANK } from "../../config/constants.js";
import { $, valueOf } from "../../utils/dom.js";

/** Re-orders rows by status (A–Z/Z–A) then priority, according to the chosen sort directions. */
function sortRows(tbody, rows, statusDir, priorityDir) {
  if (!statusDir && !priorityDir) return;
  rows.sort((a, b) => {
    let result = 0;
    if (statusDir) result = a.dataset.status.localeCompare(b.dataset.status) * (statusDir === "asc" ? 1 : -1);
    if (!result && priorityDir) {
      result = ((PRIORITY_RANK[a.dataset.priority] || 0) - (PRIORITY_RANK[b.dataset.priority] || 0)) * (priorityDir === "asc" ? 1 : -1);
    }
    return result;
  }).forEach((row) => tbody.appendChild(row));
}

export function filterRequests() {
  const tbody = $("#requestsTable tbody");
  if (!tbody) return;
  const query = valueOf("#requestSearch").trim().toLowerCase();
  const status = valueOf("#statusFilter");
  const priority = valueOf("#priorityFilter");
  const rows = [...tbody.rows];

  rows.forEach((row) => {
    row.hidden = !(
      row.textContent.toLowerCase().includes(query) &&
      (!status || row.dataset.status === status) &&
      (!priority || row.dataset.priority === priority)
    );
  });
  sortRows(tbody, rows, valueOf("#statusSort"), valueOf("#prioritySort"));
  $("#requestsNoMatch").hidden = rows.some((row) => !row.hidden);
}

export function filterReportRows() {
  const tbody = $("#reportTable tbody");
  if (!tbody) return;
  const status = valueOf("#reportStatus");
  const category = valueOf("#reportCategory");
  const priority = valueOf("#reportPriority");
  const from = valueOf("#dateFrom") ? new Date(`${valueOf("#dateFrom")}T00:00:00`) : null;
  const to = valueOf("#dateTo") ? new Date(`${valueOf("#dateTo")}T23:59:59`) : null;
  const rows = [...tbody.rows];

  rows.forEach((row) => {
    const date = new Date(row.dataset.date);
    row.hidden = !(
      (!status || row.dataset.status === status) &&
      (!category || row.dataset.category === category) &&
      (!priority || row.dataset.priority === priority) &&
      (!from || date >= from) &&
      (!to || date <= to)
    );
  });
  sortRows(tbody, rows, valueOf("#reportStatusSort"), valueOf("#reportPrioritySort"));
}

export function wireFilters() {
  $("#requestSearch")?.addEventListener("input", filterRequests);
  ["statusFilter", "priorityFilter", "statusSort", "prioritySort"].forEach((id) =>
    document.getElementById(id)?.addEventListener("change", filterRequests));
  ["dateFrom", "dateTo", "reportStatus", "reportCategory", "reportPriority", "reportStatusSort", "reportPrioritySort"].forEach((id) =>
    document.getElementById(id)?.addEventListener("change", filterReportRows));
}

/** Shows only requests with one of the given statuses (used by dashboard metric cards). */
export function applyStatusFilter(statuses) {
  if (!statuses.length) return;
  const tbody = $("#requestsTable tbody");
  if (!tbody) return;
  [...tbody.rows].forEach((row) => { row.hidden = !statuses.includes(row.dataset.status); });
}
