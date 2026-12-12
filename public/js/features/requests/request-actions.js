/** Actions on a single request: assign, close, technician update, feedback and the photo viewer. */
import { LIMITS, isAllowedImage } from "../../config/constants.js";
import { api } from "../../services/api.js";
import { showRequestDetail } from "../../core/router.js";
import { refreshBadges } from "../../core/shell.js";
import { $, esc } from "../../utils/dom.js";
import { hideModal, modal, toast } from "../../utils/ui.js";

/** Re-opens the same request so the new status, history and photos are visible. */
const reload = (id) => showRequestDetail(id, { push: false });

/* ---- Administrator ------------------------------------------------------------ */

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

  if (status === "Resolved" && !notes.trim()) return toast("Resolution notes are required before resolving.", "danger");
  if (status === "Resolved" && !proof) {
    toast("Please attach an image showing the completed work before resolving.", "danger");
    return $("#resolutionProof")?.focus();
  }
  if (proof && (!isAllowedImage(proof) || proof.size > LIMITS.maxImageBytes)) {
    return toast("Choose a JPG, PNG or WEBP image smaller than 5 MB.", "danger");
  }

  const button = document.querySelector('[data-action="tech-update"]');
  button.disabled = true;
  try {
    await api.updateRequestResolution(id, { status, resolution_notes: notes }, proof);
  } catch (error) {
    button.disabled = false;
    return toast(error?.message || "The update could not be saved.", "danger");
  }
  toast(status === "Resolved" ? "Marked as resolved. The reporter has been notified." : "Work update saved. The reporter has been notified.");
  await reload(id);
  refreshBadges();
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
      ? "A completion photo is required when marking this request as Resolved. Maximum 5 MB."
      : "A completion photo is only required when marking this request as Resolved.";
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
}
