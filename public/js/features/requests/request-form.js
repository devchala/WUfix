/** Wiring and submission of the "Submit a Maintenance Request" form. */
import { api } from "../../services/api.js";
import { LIMITS, isAllowedVideo } from "../../config/constants.js";
import { session } from "../../core/state.js";
import { render } from "../../core/router.js";
import { $, esc } from "../../utils/dom.js";
import { toast } from "../../utils/ui.js";
import { addFiles } from "./attachments.js";
import { openLiveCamera } from "./camera.js";
import { markFormClean } from "./draft.js";
import { wireLocationField } from "./location.js";

export function wireRequestForm() {
  const form = $("#requestForm");
  if (!form) return;

  const submit = form.querySelector("button[type=submit]");
  const refresh = () => { submit.disabled = !form.checkValidity(); };
  form.addEventListener("input", refresh);
  form.addEventListener("change", refresh);
  form.addEventListener("submit", submitRequest);

  const description = form.elements.description;
  const counter = $("#descCount");
  const count = () => { counter.textContent = description.value.length; };
  description.addEventListener("input", count);

  wireLocationField(form);
  $("#cameraTrigger").addEventListener("click", openLiveCamera);
  ["cameraFiles", "galleryFiles"].forEach((id) =>
    document.getElementById(id).addEventListener("change", (event) => {
      addFiles([...event.target.files]); // copy first: clearing the input empties the live FileList
      event.target.value = "";
    }),
  );

  wireVideoField();
  wireSimilarReports(form);

  refresh();
  count();
  markFormClean(); // a freshly opened (or draft-restored) form has no unsaved changes
}

/** One optional short video: type and size are checked here for convenience (the server checks again). */
function wireVideoField() {
  const input = $("#videoFile");
  const preview = $("#videoPreview");
  input?.addEventListener("change", () => {
    const file = input.files?.[0];
    preview.textContent = "";
    if (!file) return;
    if (!isAllowedVideo(file) || file.size > LIMITS.maxVideoBytes) {
      toast("Choose an MP4, MOV or WEBM video smaller than 12 MB (about 10 seconds).", "danger");
      input.value = "";
      return;
    }
    preview.innerHTML = `<i class="bi bi-camera me-1"></i>${esc(file.name)} · ${(file.size / 1048576).toFixed(1)} MB`;
  });
}

/**
 * Same place, same problem: when the student picks a category and a location, open reports of that problem are shown.
 * "I have the same problem" makes the student follow the existing report (they get every update) instead of filing a copy.
 */
function wireSimilarReports(form) {
  const box = $("#similarBox");
  if (!box) return;
  let timer;
  let latest = 0;
  const check = async () => {
    const category = form.elements.category.value;
    const location = form.elements.location.value.trim();
    const mine = ++latest;
    if (!category || !location) { box.hidden = true; return; }
    let list = [];
    try { list = await api.similarRequests(category, location); } catch { return; }
    if (mine !== latest) return; // an older answer arrived late
    if (!list.length) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<div class="similar-box">
      <h6 class="fw-bold mb-1"><i class="bi bi-lightbulb me-1"></i>This problem may already be reported</h6>
      <p class="small muted mb-2">Open reports for “${esc(category)}” at “${esc(location)}”. If it is the same problem, follow it instead of sending a copy: you will get every update. If yours is different, just continue below.</p>
      ${list.map((s) => `<div class="similar-item"><div class="small"><strong>${esc(s.request_reference)}</strong> · ${esc(s.status)}${s.supporters_count ? ` · ${s.supporters_count + 1} students` : ""}<br><span class="muted">${esc(s.description)}</span></div>
        ${s.mine ? '<span class="badge text-bg-success">You already follow this</span>' : `<button type="button" class="btn btn-sm btn-primary" data-action="support-request" data-id="${s.request_id}">I have the same problem</button>`}</div>`).join("")}
    </div>`;
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(check, 400); };
  form.elements.category.addEventListener("change", later);
  form.elements.location.addEventListener("input", later);
  form.elements.location.addEventListener("change", later);
  later();
}

async function submitRequest(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;

  const submit = form.querySelector("button[type=submit]");
  const label = submit.innerHTML;
  submit.disabled = true;
  submit.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Sending…';

  const data = new FormData(form);
  try {
    // The photos and video travel with the request, so the officer (and later the assigned technician) can see them.
    await api.submitRequest(
      {
        category: data.get("category"),
        location: data.get("location"),
        latitude: data.get("latitude") || "",
        longitude: data.get("longitude") || "",
        priority: data.get("priority"),
        description: data.get("description"),
      },
      session.selectedFiles,
      $("#videoFile")?.files?.[0] || null,
    );
    await api.deleteDraft(); // the draft has been sent
  } catch (error) {
    submit.disabled = false;
    submit.innerHTML = label;
    return toast(error?.message || "The request could not be submitted.", "danger");
  }
  const photos = session.selectedFiles.length;
  toast(`Maintenance request submitted${photos ? ` with ${photos} photo${photos > 1 ? "s" : ""}` : ""}. The Student Services Officer has been notified.`);
  render("requests");
}
