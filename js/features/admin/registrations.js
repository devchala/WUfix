/**
 * Administrator: approve or reject pending registrations.
 * As soon as a registration is reviewed its row fades out of the list (no page reload), the counters
 * update, and — once the list is empty — the "no pending registrations" state appears.
 */
import { api } from "../../services/api.js";
import { refreshBadges } from "../../core/shell.js";
import { noPendingState, pendingSummary } from "../../views/registrations.js";
import { $, $$, esc } from "../../utils/dom.js";
import { hideModal, modal, toast } from "../../utils/ui.js";

const rowOf = (id) => document.querySelector(`[data-user-row="${id}"]`);
const setRowBusy = (row, busy) => row?.querySelectorAll("button").forEach((b) => { b.disabled = busy; });

/** Fades the row out, removes it, then refreshes the summary and the empty state. */
function removeRow(id) {
  const row = rowOf(id);
  if (!row) return;
  row.classList.add("row-leaving");
  setTimeout(() => {
    row.remove();
    const left = $$("[data-user-row]").length;
    const summary = $("#pendingSummary");
    if (summary) summary.textContent = pendingSummary(left);
    if (!left) $("#registrationList").innerHTML = noPendingState();
  }, 280);
}

/** Something already happened to this registration elsewhere: just drop it from the list. */
const alreadyHandled = (error) => ["already_reviewed", "not_found"].includes(error?.code);

export async function approveUser(id) {
  const row = rowOf(id);
  const name = row?.dataset.name || "The applicant";
  setRowBusy(row, true);
  try {
    await api.reviewRegistration(id, "approve");
  } catch (error) {
    if (alreadyHandled(error)) {
      toast(error.message, "warning");
      removeRow(id);
      return refreshBadges();
    }
    setRowBusy(row, false);
    return toast(error?.message || "The registration could not be approved.", "danger");
  }
  toast(`${name} approved. They can now sign in with their Gmail and password.`);
  removeRow(id);
  refreshBadges();
}

export function rejectUser(id) {
  const name = rowOf(id)?.dataset.name || "this applicant";
  modal(
    "Reject registration",
    `<p>Reject the registration of <strong>${esc(name)}</strong>? They will see your reason when they try to sign in.</p>
     <label class="form-label" for="rejectReason">Reason *</label>
     <textarea class="form-control" id="rejectReason" maxlength="250" rows="3" required></textarea>`,
    `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
     <button class="btn btn-danger" id="confirmReject">Reject registration</button>`,
  );
  $("#confirmReject").onclick = async (event) => {
    const reason = $("#rejectReason").value;
    if (!reason.trim()) {
      toast("Please provide a rejection reason.", "danger");
      return $("#rejectReason").focus();
    }
    event.currentTarget.disabled = true;
    try {
      await api.reviewRegistration(id, "reject", reason);
    } catch (error) {
      hideModal();
      if (alreadyHandled(error)) {
        toast(error.message, "warning");
        removeRow(id);
        return refreshBadges();
      }
      return toast(error?.message || "The registration could not be rejected.", "danger");
    }
    hideModal();
    toast(`${name} was rejected.`);
    removeRow(id);
    refreshBadges();
  };
}
