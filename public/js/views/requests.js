import { api } from "../services/api.js";
import { OFFICER_ROLE, PRIORITIES, REQUEST_STATUSES, isReporter } from "../config/constants.js";
import { dataTable, empty, optionList, pageHeading, requestRows } from "../components/ui-parts.js";
import { esc } from "../utils/dom.js";
import { formatDateTime } from "../utils/format.js";

const draftCard = (draft) => `
  <div class="card draft-card p-3 mb-3">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
      <div>
        <div class="fw-bold"><i class="bi bi-journal-text me-2"></i>Saved draft</div>
        <div class="small muted">
          ${esc(draft.category || "No category")} · ${esc(draft.location || "No location yet")}
          · saved ${esc(formatDateTime(draft.saved_at))}
        </div>
      </div>
      <div class="d-flex gap-2">
        <button class="btn btn-sm btn-primary" data-action="resume-draft">Continue</button>
        <button class="btn btn-sm btn-outline-danger" data-action="delete-draft" data-after="requests">Delete</button>
      </div>
    </div>
  </div>`;

export async function requestsView(user) {
  const reporter = isReporter(user.role);
  const wide = user.role === "Administrator" || user.role === "Management" || user.role === OFFICER_ROLE;
  const [all, draft] = await Promise.all([api.listRequests(), reporter ? api.getDraft() : null]);

  // The server already limits the list to what this person may see (a student also gets the reports they follow).
  const items = user.role === "Technician" ? all.filter((r) => r.technician_id === user.user_id) : all;

  const title = reporter ? "My Requests"
    : user.role === "Technician" ? "My Assigned Requests"
    : user.role === "Management" ? "Maintenance Reports"
    : user.role === "Administrator" ? "Completed Reports"
    : "All Maintenance Requests";

  const action = reporter ? `<button class="btn btn-primary" data-action="new-request">New Request</button>`
    : user.role === "Administrator" ? `<button class="btn btn-outline-primary" data-action="export-reports"><i class="bi bi-download me-1"></i>Download backup (CSV)</button>`
    : "";

  return `
    ${pageHeading(title, "", action)}
    ${draft ? draftCard(draft) : ""}
    <div class="filter-bar mb-3 row g-2">
      <div class="col-lg-3 col-md-6"><input class="form-control" id="requestSearch" placeholder="Search reference, location, category…" aria-label="Search requests"></div>
      <div class="col-lg-2 col-md-6"><select class="form-select" id="statusFilter" aria-label="Filter by status"><option value="">All statuses</option>${optionList(REQUEST_STATUSES)}</select></div>
      <div class="col-lg-2 col-md-6"><select class="form-select" id="priorityFilter" aria-label="Filter by priority"><option value="">All priorities</option>${optionList(PRIORITIES)}</select></div>
      <div class="col-lg-2 col-md-6"><select class="form-select" id="statusSort" aria-label="Sort by status"><option value="">Status order</option><option value="asc">Status A–Z</option><option value="desc">Status Z–A</option></select></div>
      <div class="col-lg-2 col-md-6"><select class="form-select" id="prioritySort" aria-label="Sort by priority"><option value="">Priority order</option><option value="desc">Highest first</option><option value="asc">Lowest first</option></select></div>
      <div class="col-lg-1 col-md-6"><button class="btn btn-outline-secondary w-100" data-action="clear-filters">Clear</button></div>
    </div>
    <div id="requestsTable">
      ${items.length
        ? dataTable(["Reference", ...(wide ? ["Submitted by"] : []), "Category", "Location", "Priority", "Status", "Technician", ""], requestRows(items, { showReporter: wide, showPhotos: user.role !== "Management" && user.role !== "Administrator" }))
        : empty("bi-inbox", "No matching requests", "Try changing your filters or submit a new request.")}
      <div id="requestsNoMatch" hidden>${empty("bi-search", "No matching requests", "Try changing your search or filters.")}</div>
    </div>`;
}
