import { api } from "../services/api.js";
import { LIMITS } from "../config/constants.js";
import { optionList, pageHeading } from "../components/ui-parts.js";
import { esc } from "../utils/dom.js";
import { formatDateTime } from "../utils/format.js";

const draftBanner = (draft) => `
  <div class="draft-banner" role="status">
    <i class="bi bi-journal-text"></i>
    <div class="draft-text">
      <strong>Draft restored.</strong> Saved ${esc(formatDateTime(draft.saved_at))}.
      ${draft.image_count ? `Your ${draft.image_count} photo(s) are not stored in drafts — please attach them again.` : ""}
    </div>
    <button type="button" class="btn btn-sm btn-outline-danger" data-action="delete-draft" data-after="new-request">Delete draft</button>
  </div>`;

/** Submit form. Pre-filled from the user's saved draft when one exists. */
export async function newRequestForm() {
  const [state, draft] = await Promise.all([api.getReferenceData(), api.getDraft()]);
  const d = draft || {};

  return `
    ${pageHeading("Submit a Maintenance Request")}
    ${draft ? draftBanner(draft) : ""}
    <form id="requestForm" class="card p-4" novalidate>
      <div class="row g-3">
        <div class="col-md-6">
          <label class="form-label" for="reqCategory">Request category *</label>
          <select class="form-select" id="reqCategory" name="category" required>
            <option value="">Select category</option>${optionList(state.categories, d.category)}
          </select>
        </div>

        <div class="col-md-6">
          <label class="form-label" for="reqLocation">Campus location *</label>
          <input class="form-control" id="reqLocation" name="location" list="campusLocationSuggestions" required
                 value="${esc(d.location || "")}" placeholder="Type building, block, room or landmark">
          <datalist id="campusLocationSuggestions">${state.locations.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>
          <div class="d-flex flex-wrap gap-2 mt-2">
            <button type="button" class="btn btn-sm btn-outline-primary" id="useLiveLocation"><i class="bi bi-crosshair me-1"></i>Use my live location</button>
            <a class="btn btn-sm btn-outline-secondary" id="openGoogleMaps" href="https://www.google.com/maps" target="_blank" rel="noopener"><i class="bi bi-map me-1"></i>Open Google Maps</a>
          </div>
          <input type="hidden" name="latitude" value="${esc(d.latitude || "")}">
          <input type="hidden" name="longitude" value="${esc(d.longitude || "")}">
        </div>

        <div class="col-md-6">
          <label class="form-label" for="reqPriority">Priority *</label>
          <select class="form-select" id="reqPriority" name="priority" required>
            ${optionList(["Normal", "Low", "High", "Urgent"], d.priority || "Normal")}
          </select>
        </div>

        <div class="col-12" id="similarBox" hidden></div>

        <div class="col-12">
          <label class="form-label" for="reqDescription">Problem description *</label>
          <textarea class="form-control" id="reqDescription" name="description" rows="5" maxlength="${LIMITS.maxDescription}" required
                    placeholder="Describe what happened, where it happened, and any relevant details…">${esc(d.description || "")}</textarea>
          <div class="text-end small muted"><span id="descCount">0</span>/${LIMITS.maxDescription}</div>
        </div>

        <div class="col-12">
          <label class="form-label">Attach images (optional)</label>
          <p class="small muted">Up to ${LIMITS.maxImages} images, 5 MB each (JPG, PNG, WEBP).</p>
          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="btn btn-outline-primary" id="cameraTrigger"><i class="bi bi-camera me-1"></i>Take photo</button>
            <input class="visually-hidden" type="file" id="cameraFiles" accept="image/*" capture="environment">
            <label class="btn btn-outline-primary mb-0"><i class="bi bi-images me-1"></i>Choose from gallery
              <input class="visually-hidden" type="file" id="galleryFiles" accept="image/jpeg,image/png,image/webp" multiple>
            </label>
          </div>
          <div id="imagePreviews" class="mt-3"></div>
        </div>

        <div class="col-12">
          <label class="form-label" for="videoFile">Attach a short video (optional)</label>
          <p class="small muted">One video, up to 12 MB (about 10 seconds): MP4, MOV or WEBM. It helps the technician understand the problem.</p>
          <input class="form-control" type="file" id="videoFile" accept="video/mp4,video/quicktime,video/webm" capture="environment">
          <div id="videoPreview" class="small mt-2"></div>
        </div>

        <div class="col-12 d-flex flex-wrap justify-content-end gap-2">
          <button type="button" class="btn btn-light" data-page="dashboard">Cancel</button>
          <button type="button" class="btn btn-outline-secondary" data-action="save-draft"><i class="bi bi-journal-text me-1"></i>Save draft</button>
          <button type="submit" class="btn btn-primary" disabled><i class="bi bi-send me-1"></i>Submit Request</button>
        </div>
      </div>
    </form>`;
}
