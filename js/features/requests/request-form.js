/** Wiring and submission of the "Submit a Maintenance Request" form. */
import { api } from "../../services/api.js";
import { session } from "../../core/state.js";
import { render } from "../../core/router.js";
import { $ } from "../../utils/dom.js";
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

  refresh();
  count();
  markFormClean(); // a freshly opened (or draft-restored) form has no unsaved changes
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
    // The photos travel with the request, so the administrator (and later the assigned technician) can see them.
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
    );
    await api.deleteDraft(); // the draft has been sent
  } catch (error) {
    submit.disabled = false;
    submit.innerHTML = label;
    return toast(error?.message || "The request could not be submitted.", "danger");
  }
  const photos = session.selectedFiles.length;
  toast(`Maintenance request submitted${photos ? ` with ${photos} photo${photos > 1 ? "s" : ""}` : ""}. The administrator has been notified.`);
  render("requests");
}
