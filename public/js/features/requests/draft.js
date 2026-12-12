/**
 * Request drafts: asks "save as draft?" whenever the reporter leaves the request form
 * with unsaved details (Cancel, sidebar link, sign out, browser back).
 */
import { api } from "../../services/api.js";
import { session } from "../../core/state.js";
import { $ } from "../../utils/dom.js";
import { hideModal, modal, toast } from "../../utils/ui.js";

const FIELDS = ["category", "location", "priority", "description", "latitude", "longitude"];

/** Current values of the request form, or null when it is not on screen. */
export function readRequestForm() {
  const form = $("#requestForm");
  if (!form) return null;
  const data = new FormData(form);
  return Object.fromEntries(FIELDS.map((key) => [key, String(data.get(key) ?? "").trim()]));
}

const hasContent = (values) => !!(values && (values.category || values.location || values.description));

/** Fingerprint of the form (fields + attached photos) used to detect changes. */
const signature = () =>
  JSON.stringify({ fields: readRequestForm(), files: session.selectedFiles.map((f) => `${f.name}:${f.size}`) });

/** Call after the form is shown or a draft is saved: "this is the clean state". */
export const markFormClean = () => {
  session.formBaseline = signature();
};

export const isRequestFormDirty = () => !!$("#requestForm") && signature() !== session.formBaseline;

/** Saves the form as the user's draft. Returns false when there was nothing to save. */
export async function saveCurrentDraft() {
  const values = readRequestForm();
  if (!hasContent(values)) {
    toast("Add some details before saving a draft.", "warning");
    return false;
  }
  await api.saveDraft({ ...values, image_count: session.selectedFiles.length });
  markFormClean();
  toast("Draft saved. Continue it from Submit Request or My Requests.");
  return true;
}

/** Resolves to "save", "discard" or "stay" (closing the dialog means stay). */
function askDraftChoice() {
  return new Promise((resolve) => {
    let choice = "stay";
    const photoNote = session.selectedFiles.length
      ? `<p class="small muted mb-0"><i class="bi bi-info-circle me-1"></i>Attached photos are not stored in drafts; you will need to add them again.</p>`
      : "";
    modal(
      "Save this request as a draft?",
      `<p>You have details that haven't been submitted yet. Do you want to save them as a draft so you can finish later?</p>${photoNote}`,
      `<button class="btn btn-light me-auto" data-draft-choice="stay">Keep editing</button>
       <button class="btn btn-outline-danger" data-draft-choice="discard">Don't save</button>
       <button class="btn btn-primary" data-draft-choice="save"><i class="bi bi-journal-text me-1"></i>Save as draft</button>`,
    );
    const dialog = $("#appModal");
    const onClick = (event) => {
      const button = event.target.closest("[data-draft-choice]");
      if (!button) return;
      choice = button.dataset.draftChoice;
      hideModal();
    };
    dialog.addEventListener("click", onClick);
    dialog.addEventListener("hidden.bs.modal", () => {
      dialog.removeEventListener("click", onClick);
      resolve(choice);
    }, { once: true });
  });
}

/**
 * Runs `proceed` right away, unless the request form has unsaved changes —
 * then the reporter chooses first. Returns true when `proceed` ran.
 */
export async function guardUnsaved(proceed) {
  if (session.page !== "new-request" || !isRequestFormDirty()) {
    await proceed();
    return true;
  }
  const choice = await askDraftChoice();
  if (choice === "stay") return false;
  if (choice === "save" && !(await saveCurrentDraft())) return false;
  await proceed();
  return true;
}

/** Native browser warning when the tab is closed or reloaded with unsaved changes. */
export function initUnsavedWarning() {
  window.addEventListener("beforeunload", (event) => {
    if (session.user && session.page === "new-request" && isRequestFormDirty()) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
}

/** Removes the saved draft, then opens `after` ("requests" or "new-request"). */
export async function deleteDraft(after, render) {
  await api.deleteDraft();
  toast("Draft deleted.");
  await render(after || "requests");
}

