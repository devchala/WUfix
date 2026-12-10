import { api } from "../services/api.js";
import { FINISHED_STATUSES, PRIORITIES, isReporter } from "../config/constants.js";
import { empty, pageHeading, statusBadge } from "../components/ui-parts.js";
import { esc } from "../utils/dom.js";
import { formatDateTime } from "../utils/format.js";

const imageSrc = (image) => image.url || image.data || "";

const timeline = (history = []) =>
  history.map((h) => `
    <div class="timeline-item">
      <div class="fw-bold">${esc(h.status)}</div><div>${esc(h.note)}</div>
      <small class="muted">${esc(h.actor)} · ${esc(formatDateTime(h.at))}</small>
    </div>`).join("");

/** Clickable thumbnails; a click opens the full-size photo (core/actions.js → "view-image"). */
const photoGrid = (images, who) => `
  <div class="photo-grid">
    ${images.map((image, i) => `
      <button type="button" class="photo-thumb" data-action="view-image" data-caption="${esc(image.name)}"
              aria-label="Open photo ${i + 1} of ${images.length}: ${esc(image.name)}">
        <img src="${esc(imageSrc(image))}" alt="Photo ${i + 1} ${who}: ${esc(image.name)}" loading="lazy">
        <span class="photo-zoom"><i class="bi bi-arrows-fullscreen" aria-hidden="true"></i></span>
      </button>`).join("")}
  </div>`;

const reporterPhotos = (images, role) => `
  <hr>
  <section aria-labelledby="reporterPhotosTitle">
    <h6 class="fw-bold" id="reporterPhotosTitle"><i class="bi bi-images me-2"></i>${role === "Technician" || role === "Administrator" ? "Photos from the reporter" : "Photos you attached"}
      <span class="badge text-bg-light border ms-1">${images.length}</span></h6>
    ${images.length
      ? photoGrid(images, "attached by the reporter")
      : `<p class="small muted mb-0">${isReporter(role) ? "You did not attach any photos." : "The reporter did not attach any photos."}</p>`}
  </section>`;

const adminActions = (r, technicians) => {
  const finished = FINISHED_STATUSES.includes(r.status);
  const closeButton = ["Closed", "Rejected"].includes(r.status) ? ""
    : `<button class="btn btn-outline-secondary w-100" data-action="close-request" data-id="${r.request_id}">Close request</button>`;
  if (finished) {
    return `<p class="small muted">This request is <strong>${esc(r.status)}</strong>, so its technician and priority can no longer be changed.</p>${closeButton}`;
  }
  if (!technicians.length) {
    return `<div class="alert alert-warning small"><i class="bi bi-exclamation-triangle me-1"></i>There is no active technician yet. Add one first, then come back to assign this request.</div>
            <button class="btn btn-primary w-100 mb-2" data-page="technicians">Add a technician</button>${closeButton}`;
  }
  const options = technicians
    .map((t) => `<option value="${t.user_id}" ${t.user_id === r.technician_id ? "selected" : ""}>${esc(t.full_name)}</option>`)
    .join("");
  return `
    <label class="form-label mt-2" for="detailPriority">Priority</label>
    <select id="detailPriority" class="form-select mb-2">
      ${PRIORITIES.map((p) => `<option ${p === r.priority ? "selected" : ""}>${p}</option>`).join("")}
    </select>
    <label class="form-label" for="detailTech">Assign technician</label>
    <select id="detailTech" class="form-select mb-1">
      ${r.technician_id ? "" : `<option value="" selected disabled>Select a technician…</option>`}${options}
    </select>
    <small class="muted d-block mb-3">The technician is notified as soon as you save, and sees the reporter's photos.</small>
    <button class="btn btn-primary w-100 mb-2" id="saveAssignment" data-action="assign-request" data-id="${r.request_id}"
            data-initial-tech="${r.technician_id ?? ""}" data-initial-priority="${esc(r.priority)}" disabled>
      Save assignment
    </button>
    ${closeButton}`;
};

const technicianActions = (r) => {
  if (FINISHED_STATUSES.includes(r.status)) {
    return `<p class="small muted mb-0">You marked this request as <strong>${esc(r.status)}</strong>. No further updates are needed.</p>`;
  }
  return `
    <label class="form-label mt-2" for="techStatus">Update status</label>
    <select class="form-select mb-2" id="techStatus"><option>In Progress</option><option>Resolved</option></select>
    <label class="form-label" for="techNotes">Progress / resolution notes</label>
    <textarea id="techNotes" class="form-control mb-3" rows="4" placeholder="Describe work completed…"></textarea>
    <label class="form-label" for="resolutionProof">Completion photo proof
      <span class="text-danger" id="resolutionProofRequired" hidden>* Required for Resolved</span>
    </label>
    <input class="form-control mb-2" type="file" id="resolutionProof" accept="image/png,image/jpeg,image/webp">
    <small class="muted d-block mb-2" id="resolutionProofHint">A completion photo is only required when marking this request as Resolved.</small>
    <div id="resolutionProofPreview" class="mb-3"></div>
    <button class="btn btn-primary w-100" data-action="tech-update" data-id="${r.request_id}">Save update</button>`;
};

const reporterActions = (r) => {
  if (["Resolved", "Closed"].includes(r.status)) {
    return r.feedback_submitted
      ? `<p class="small mb-0 text-success"><i class="bi bi-check-circle-fill me-1"></i>Thank you — your feedback was sent.</p>`
      : `<button class="btn btn-primary w-100" data-action="feedback" data-id="${r.request_id}">Leave feedback</button>`;
  }
  return `<p class="small muted mb-0">You will get a notification when the status changes. You can follow it in the status history.</p>`;
};

export async function requestDetail(id, user) {
  // The server only returns requests this user may see (reporter: own, technician: assigned, administrator/management: all).
  const [r, technicians] = await Promise.all([
    api.getRequest(id),
    user.role === "Administrator" ? api.listTechnicians() : [],
  ]);
  if (!r) return empty("bi-exclamation-circle", "Request not found", "This request may no longer be available, or it is not assigned to you.");

  const admin = user.role === "Administrator";
  const tech = user.role === "Technician";
  const reporter = isReporter(user.role);
  const showPhotos = admin || tech || reporter; // never Management

  const actions = admin ? adminActions(r, technicians)
    : tech ? technicianActions(r)
    : reporter ? reporterActions(r)
    : `<p class="small muted mb-0">You can view request details and status history here.</p>`;

  const mapLink = r.latitude && r.longitude
    ? `<a class="btn btn-sm btn-outline-primary mt-3" href="https://www.google.com/maps?q=${encodeURIComponent(`${r.latitude},${r.longitude}`)}" target="_blank" rel="noopener"><i class="bi bi-geo-alt me-1"></i>View reported location on Google Maps</a>`
    : "";

  const proof = r.resolution_proof && (admin || reporter || tech)
    ? `<hr><section class="resolution-proof" aria-labelledby="proofTitle">
         <h6 class="fw-bold" id="proofTitle"><i class="bi bi-patch-check me-2"></i>Technician completion proof</h6>
         ${photoGrid([r.resolution_proof], "of the completed work")}
         <small class="d-block muted mt-2">Uploaded by the technician: ${esc(r.resolution_proof.name)}</small>
       </section>`
    : "";

  return `
    <div class="mb-3"><button class="btn btn-sm btn-light border" data-page="requests"><i class="bi bi-arrow-left me-1"></i>Back to requests</button></div>
    ${pageHeading(esc(r.request_reference), `${esc(r.category)} · ${esc(r.location)}`, statusBadge(r.status))}
    <div class="row g-3">
      <div class="col-lg-8">
        <div class="card p-4 mb-3">
          <div class="d-flex justify-content-between"><h5 class="fw-bold">Problem description</h5>${statusBadge(r.status)}</div>
          <p style="white-space: pre-line">${esc(r.description)}</p>
          <div class="row small g-2">
            <div class="col-md-3 col-6"><span class="muted">Submitted by</span><div>${esc(r.reporter)}</div></div>
            <div class="col-md-3 col-6"><span class="muted">Submitted on</span><div>${esc(formatDateTime(r.created_at))}</div></div>
            <div class="col-md-3 col-6"><span class="muted">Priority</span><div>${esc(r.priority)}</div></div>
            <div class="col-md-3 col-6"><span class="muted">Technician</span><div>${esc(r.technician || "—")}</div></div>
          </div>
          ${mapLink}
          ${showPhotos ? reporterPhotos(r.images || [], user.role) : ""}
          ${r.resolution_notes ? `<hr><b>Resolution notes</b><p style="white-space: pre-line">${esc(r.resolution_notes)}</p>` : ""}
          ${proof}
        </div>
        <div class="card p-4"><h5 class="fw-bold mb-3">Status history</h5><div class="timeline">${timeline(r.history)}</div></div>
      </div>
      <div class="col-lg-4"><div class="card p-3"><h6 class="fw-bold">Request actions</h6>${actions}</div></div>
    </div>`;
}
