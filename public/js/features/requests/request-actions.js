/** Actions on a single request: assign, close, technician update, feedback and the photo viewer. */
import { LIMITS, isAllowedImage, isAllowedVideo } from "../../config/constants.js";
import { api } from "../../services/api.js";
import { showRequestDetail } from "../../core/router.js";
import { refreshBadges } from "../../core/shell.js";
import { $, esc } from "../../utils/dom.js";
import { hideModal, modal, toast } from "../../utils/ui.js";

/** Re-opens the same request so the new status, history and photos are visible. */
const reload = (id) => showRequestDetail(id, { push: false });

/* ---- Student Services Officer ------------------------------------------------------------ */

export async function assignRequest(id) {
  const select = $("#detailTech");
  const technicianId = select?.value;
  if (!technicianId) {
    toast("Choose a technician first.", "warning");
    return select?.focus();
  }
  const button = $("#saveAssignment");
  const technicianName = select.selectedOptions[0].textContent;
  const techChanged = technicianId !== button.dataset.initialTech;
  button.disabled = true;
  button.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving…';
  try {
    await api.assignRequest(id, { technician_id: Number(technicianId), priority: $("#detailPriority").value });
  } catch (error) {
    toast(error?.message || "The assignment could not be saved.", "danger");
    button.textContent = "Save assignment";
    button.disabled = false;
    return;
  }
  toast(techChanged ? `Assigned to ${technicianName}. They have been notified.` : "Priority updated. The technician has been notified.");
  await reload(id);
  refreshBadges();
}

export function closeRequest(id) {
  modal(
    "Close request",
    "<p class='mb-0'>Confirm that this request should be closed? The reporter will be notified.</p>",
    "<button class='btn btn-light' data-bs-dismiss='modal'>Cancel</button><button class='btn btn-primary' id='confirmClose'>Close request</button>",
  );
  $("#confirmClose").onclick = async (event) => {
    event.currentTarget.disabled = true;
    try {
      await api.closeRequest(id);
    } catch (error) {
      hideModal();
      return toast(error?.message || "The request could not be closed.", "danger");
    }
    hideModal();
    toast("Request closed. The reporter has been notified.");
    reload(id);
  };
}

/* ---- Technician --------------------------------------------------------------- */

export async function technicianUpdate(id) {
  const status = $("#techStatus").value;
  const notes = $("#techNotes").value;
  const proof = $("#resolutionProof")?.files?.[0];
  const video = $("#resolutionVideo")?.files?.[0];

  if (status === "Resolved" && !notes.trim()) return toast("Resolution notes are required before resolving.", "danger");
  if (status === "Resolved" && !proof && !video) {
    toast("Please attach a photo or a short video showing the completed work before resolving.", "danger");
    return $("#resolutionProof")?.focus();
  }
  if (proof && (!isAllowedImage(proof) || proof.size > LIMITS.maxImageBytes)) {
    return toast("Choose a JPG, PNG or WEBP image smaller than 5 MB.", "danger");
  }
  if (video && (!isAllowedVideo(video) || video.size > LIMITS.maxVideoBytes)) {
    return toast("Choose an MP4, MOV or WEBM video smaller than 12 MB (about 10 seconds).", "danger");
  }

  const button = document.querySelector('[data-action="tech-update"]');
  button.disabled = true;
  try {
    await api.updateRequestResolution(id, { status, resolution_notes: notes }, proof, video);
  } catch (error) {
    button.disabled = false;
    return toast(error?.message || "The update could not be saved.", "danger");
  }
  toast(status === "Resolved" ? "Marked as resolved. The reporter has been notified." : "Work update saved. The reporter has been notified.");
  await reload(id);
  refreshBadges();
}

/** A student has the same problem at the same place as an existing report: follow it instead of filing a copy. */
export async function supportRequest(id) {
  try {
    await api.supportRequest(id);
  } catch (error) {
    return toast(error?.message || "You could not follow this report.", "danger");
  }
  toast("You now follow this report and will receive every update.");
  showRequestDetail(id);
}

/** The problem is beyond what the technician can fix: the officer and the student are told at once. */
export function escalateRequest(id) {
  modal(
    "Report a problem you cannot fix",
    `<p class="small muted">The Student Services Officer and the student will be notified immediately. The officer will assign someone else or reject the request.</p>
     <label class="form-label" for="escalateReason">What is the problem? <span class="text-danger">*</span></label>
     <textarea class="form-control" id="escalateReason" rows="4" maxlength="500" placeholder="e.g. The pipe is inside the wall and needs a plumber with special equipment."></textarea>`,
    "<button class='btn btn-light' data-bs-dismiss='modal'>Cancel</button><button class='btn btn-danger' id='confirmEscalate'>Notify officer and student</button>",
  );
  $("#confirmEscalate").onclick = async (event) => {
    const reason = $("#escalateReason").value.trim();
    if (reason.length < 5) return toast("Please explain the problem in a few words.", "warning");
    event.currentTarget.disabled = true;
    try {
      await api.escalateRequest(id, reason);
    } catch (error) {
      hideModal();
      return toast(error?.message || "The report could not be sent.", "danger");
    }
    hideModal();
    toast("The officer and the student have been notified.");
    reload(id);
  };
}

/** The officer refuses a request that cannot be handled; the student reads the reason. */
export function rejectRequest(id) {
  modal(
    "Reject request",
    `<p class="small muted">The student will be notified with your reason. Photos and videos of the request are deleted.</p>
     <label class="form-label" for="rejectReason">Reason <span class="text-danger">*</span></label>
     <textarea class="form-control" id="rejectReason" rows="3" maxlength="500"></textarea>`,
    "<button class='btn btn-light' data-bs-dismiss='modal'>Cancel</button><button class='btn btn-danger' id='confirmReject'>Reject request</button>",
  );
  $("#confirmReject").onclick = async (event) => {
    const reason = $("#rejectReason").value.trim();
    if (!reason) return toast("Please give the student a reason.", "warning");
    event.currentTarget.disabled = true;
    try {
      await api.rejectRequest(id, reason);
    } catch (error) {
      hideModal();
      return toast(error?.message || "The request could not be rejected.", "danger");
    }
    hideModal();
    toast("Request rejected. The student has been notified.");
    reload(id);
  };
}

/** Duplicate reports of the same problem at the same place: shows them to the officer, who merges them into this request. */
async function loadSimilarPanel() {
  const panel = $("#similarPanel");
  if (!panel) return;
  const id = Number(panel.dataset.id);
  let list = [];
  try {
    list = await api.listSimilarTo(id);
  } catch {
    return;
  }
  if (!list.length) return;
  panel.innerHTML = `<div class="similar-box"><h6 class="fw-bold mb-1"><i class="bi bi-files me-1"></i>Same problem, same place</h6>
    <p class="small muted mb-2">These open reports look like duplicates. Merging closes the other report and its student follows this one.</p>
    ${list.map((s) => `<div class="similar-item"><div class="small"><strong>${esc(s.request_reference)}</strong> · ${esc(s.status)} · ${esc(s.reporter)}<br><span class="muted">${esc(s.description)}</span></div>
      <button class="btn btn-sm btn-outline-primary" data-action="merge-request" data-id="${s.request_id}" data-into="${id}">Merge it into this one</button></div>`).join("")}</div>`;
}

export function mergeRequest(duplicateId, element) {
  const into = Number(element.dataset.into);
  modal(
    "Merge duplicate report",
    "<p class='mb-0'>The other report will be closed as a duplicate. Its student(s) will follow this request and receive its updates.</p>",
    "<button class='btn btn-light' data-bs-dismiss='modal'>Cancel</button><button class='btn btn-primary' id='confirmMerge'>Merge</button>",
  );
  $("#confirmMerge").onclick = async (event) => {
    event.currentTarget.disabled = true;
    try {
      await api.mergeRequest(Number(duplicateId), into);
    } catch (error) {
      hideModal();
      return toast(error?.message || "The reports could not be merged.", "danger");
    }
    hideModal();
    toast("Merged. The student has been notified.");
    reload(into);
  };
}

/* ---- Reporter ----------------------------------------------------------------- */

export function openFeedback(id) {
  modal(
    "Rate this maintenance service",
    `<form id="feedbackForm">
       <label class="form-label" for="feedbackRating">Rating</label>
       <select class="form-select mb-3" id="feedbackRating" name="rating">
         <option value="5">5 – Excellent</option><option value="4">4 – Good</option><option value="3">3 – Average</option>
         <option value="2">2 – Poor</option><option value="1">1 – Very poor</option>
       </select>
       <label class="form-label" for="feedbackComment">Comment</label>
       <textarea class="form-control" id="feedbackComment" name="comment" maxlength="500"></textarea>
     </form>`,
    "<button class='btn btn-light' data-bs-dismiss='modal'>Cancel</button><button class='btn btn-primary' id='saveFeedback'>Submit feedback</button>",
  );
  $("#saveFeedback").onclick = async (event) => {
    event.currentTarget.disabled = true;
    try {
      await api.addFeedback({ request_id: Number(id), ...Object.fromEntries(new FormData($("#feedbackForm"))) });
    } catch (error) {
      hideModal();
      return toast(error?.message || "Your feedback could not be sent.", "danger");
    }
    hideModal();
    toast("Thank you for your feedback.");
    reload(id);
  };
}

/* ---- Photo viewer (reporter photos and completion proof) ----------------------- */

export function viewImage(_id, element) {
  const src = element.querySelector("img")?.src;
  if (!src) return;
  const caption = element.dataset.caption || "Photo";
  modal(caption, `<img class="lightbox-img" src="${esc(src)}" alt="${esc(caption)}">`,
    "<button class='btn btn-light' data-bs-dismiss='modal'>Close</button>");
}

/* ---- Request detail form helpers ------------------------------------------------ */

export function toggleResolutionProofRequirement() {
  const required = $("#techStatus")?.value === "Resolved";
  const input = $("#resolutionProof");
  const marker = $("#resolutionProofRequired");
  const hint = $("#resolutionProofHint");
  if (input) input.required = required;
  if (marker) marker.hidden = !required;
  if (hint) {
    hint.textContent = required
      ? "A completion photo or video is required when marking this request as Resolved."
      : "A completion photo or video is only required when marking this request as Resolved.";
  }
}

function previewResolutionProof(event) {
  const host = $("#resolutionProofPreview");
  const file = event.target.files?.[0];
  if (!host) return;
  host.innerHTML = "";
  if (!file) return;
  if (!isAllowedImage(file) || file.size > LIMITS.maxImageBytes) {
    toast("Choose a JPG, PNG or WEBP image smaller than 5 MB.", "danger");
    event.target.value = "";
    return;
  }
  host.innerHTML = `<div class="proof-preview-card"><img src="${URL.createObjectURL(file)}" alt="Resolution proof preview"><span>${esc(file.name)}</span></div>`;
}

/** The "Save assignment" button stays disabled until the administrator actually changes something. */
function wireAssignment() {
  const button = $("#saveAssignment");
  if (!button) return;
  const sync = () => {
    const tech = $("#detailTech").value;
    button.disabled = !tech || (tech === button.dataset.initialTech && $("#detailPriority").value === button.dataset.initialPriority);
  };
  $("#detailTech").addEventListener("change", sync);
  $("#detailPriority").addEventListener("change", sync);
  sync();
}

export function wireRequestDetail() {
  $("#resolutionProof")?.addEventListener("change", previewResolutionProof);
  $("#techStatus")?.addEventListener("change", toggleResolutionProofRequirement);
  toggleResolutionProofRequirement();
  wireAssignment();
  loadSimilarPanel();
}
