import { api } from "../services/api.js";
import { PRIORITIES, REQUEST_STATUSES } from "../config/constants.js";
import { dataTable, optionList, pageHeading, statCard, statusBadge } from "../components/ui-parts.js";
import { esc } from "../utils/dom.js";
import { formatDateTime } from "../utils/format.js";

const select = (id, label, firstOption, options) =>
  `<div class="col-md-3"><label class="form-label" for="${id}">${label}</label>
     <select class="form-select" id="${id}"><option value="">${firstOption}</option>${options}</select></div>`;

export async function reportsView() {
  const requests = await api.listRequests();
  const counts = REQUEST_STATUSES.map((s) => ({ s, n: requests.filter((r) => r.status === s).length }));
  const categories = [...new Set(requests.map((r) => r.category))];

  const rows = requests.map((r) => `
    <tr data-status="${esc(r.status)}" data-priority="${esc(r.priority)}" data-category="${esc(r.category)}" data-date="${esc(r.updated_at)}">
      <td class="px-3">${esc(r.request_reference)}</td><td>${esc(r.category)}</td><td>${esc(r.priority)}</td>
      <td>${statusBadge(r.status)}</td><td>${esc(r.technician || "—")}</td><td>${esc(formatDateTime(r.updated_at))}</td>
    </tr>`).join("");

  return `
    ${pageHeading("Maintenance Reports", "Read-only overview of maintenance activity and performance.")}
    <div class="filter-bar mb-3 row g-2">
      <div class="col-md-3"><label class="form-label" for="dateFrom">From</label><input type="date" class="form-control" id="dateFrom"></div>
      <div class="col-md-3"><label class="form-label" for="dateTo">To</label><input type="date" class="form-control" id="dateTo"></div>
      ${select("reportStatus", "Status", "All statuses", optionList(REQUEST_STATUSES))}
      ${select("reportCategory", "Category", "All categories", optionList(categories))}
      ${select("reportPriority", "Priority", "All priorities", optionList(PRIORITIES))}
      ${select("reportStatusSort", "Sort by status", "Default order", `<option value="asc">A–Z</option><option value="desc">Z–A</option>`)}
      ${select("reportPrioritySort", "Sort by priority", "Default order", `<option value="desc">Highest first</option><option value="asc">Lowest first</option>`)}
    </div>
    <div class="row g-3 mb-4">
      ${counts.slice(0, 4).map((x) => `<div class="col-6 col-lg-3">${statCard(x.s, x.n, "bi-bar-chart", "primary")}</div>`).join("")}
    </div>
    <div class="card p-4">
      <h6 class="fw-bold">Requests by status</h6>
      <div class="chart-bars">
        ${counts.map((x) => `<div class="chart-bar" style="height:${Math.max(5, (x.n / Math.max(1, requests.length)) * 100)}%"><span>${x.s.split(" ")[0]}</span></div>`).join("")}
      </div>
    </div>
    <div class="card mt-4">
      <div class="card-header fw-bold">Request summary</div>
      <div id="reportTable">${dataTable(["Reference", "Category", "Priority", "Status", "Technician", "Updated"], rows)}</div>
    </div>`;
}
