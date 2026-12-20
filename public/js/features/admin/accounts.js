/**
 * Administrator: create technician accounts, reset passwords (technicians and students), suspend/restore and delete accounts.
 * Passwords are typed or generated here and sent to the server once; the browser never stores them.
 */
import { api } from "../../services/api.js";
import { render } from "../../core/router.js";
import { session } from "../../core/state.js";
import { generatePassword, updatePasswordRules, passwordFieldMarkup, passwordRulesMarkup } from "../shared/password-ui.js";
import { $, esc } from "../../utils/dom.js";
import { copyText, hideModal, modal, toast } from "../../utils/ui.js";
import { isGmail, isStrongPassword, isValidPersonName, normalizeEmail, normalizeName } from "../../utils/validators.js";

/* ---- Credentials hand-over -------------------------------------------------- */

export function showCredentials({ title, name, email, password }) {
  modal(
    title,
    `<p>Share these sign-in details with <strong>${esc(name)}</strong> privately. For security the password is <strong>not shown again</strong>.</p>
     <dl class="credential-box mb-0">
       <div><dt>Gmail</dt><dd>${esc(email)}</dd></div>
       <div><dt>Password</dt><dd><code>${esc(password)}</code></dd></div>
     </dl>`,
    `<button class="btn btn-outline-primary me-auto" id="copyCredentials"><i class="bi bi-clipboard me-1"></i>Copy details</button>
     <button class="btn btn-primary" data-bs-dismiss="modal">Done</button>`,
  );
  $("#copyCredentials").onclick = async () => {
    const ok = await copyText(`WUfix sign-in\nGmail: ${email}\nPassword: ${password}`);
    toast(ok ? "Sign-in details copied." : "Could not copy automatically. Please select and copy them.", ok ? "success" : "warning");
  };
}

/** Puts a generated password in the field and reveals it so the administrator can read it. */
export function fillGenerated(input, toggleButton) {
  input.value = generatePassword();
  input.type = "text";
  toggleButton?.setAttribute("aria-pressed", "true");
  toggleButton?.setAttribute("aria-label", "Hide password");
  const icon = toggleButton?.querySelector("i");
  if (icon) icon.className = "bi bi-eye-slash";
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

/* ---- Add technician ----------------------------------------------------------- */

const mark = (input, ok) => {
  input.classList.toggle("is-invalid", input.value !== "" && !ok);
  input.classList.toggle("is-valid", input.value !== "" && ok);
};

export function wireTechnicianForm() {
  const form = $("#technicianForm");
  if (!form) return;
  const { full_name: name, email, password } = form.elements;
  const submit = $("#technicianSubmit");

  const validate = () => {
    const nameOk = isValidPersonName(name.value);
    const emailOk = isGmail(email.value);
    mark(name, nameOk);
    mark(email, emailOk);
    updatePasswordRules("#techPasswordRules", password.value);
    submit.disabled = !(nameOk && emailOk && isStrongPassword(password.value));
  };
  form.addEventListener("input", validate);
  $("#generatePassword").addEventListener("click", () => fillGenerated(password, form.querySelector("[data-toggle-password]")));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const payload = { full_name: normalizeName(name.value), email: normalizeEmail(email.value), password: password.value };
    submit.disabled = true;
    submit.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Creating…';
    try {
      await api.createTechnician(payload);
    } catch (error) {
      submit.innerHTML = '<i class="bi bi-person-plus me-1"></i>Create technician account';
      validate();
      return toast(error?.message || "The technician could not be created.", "danger");
    }
    toast(`${payload.full_name} can now sign in as a technician.`);
    await render("technicians"); // refreshes the table and clears the form (and the password with it)
    showCredentials({ title: "Technician account created", name: payload.full_name, email: payload.email, password: payload.password });
  });
  validate();
}

/** Administrator: create THE Student Services Officer account (one only). */
export function wireOfficerForm() {
  const form = $("#officerForm");
  if (!form) return;
  const { full_name: name, email, password } = form.elements;
  $("#officerGenerate").addEventListener("click", () => fillGenerated(password));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = { full_name: normalizeName(name.value), email: normalizeEmail(email.value), password: password.value };
    if (!isValidPersonName(payload.full_name)) return toast("Enter the officer's full name using letters only.", "danger");
    if (!isGmail(payload.email)) return toast("Use a Gmail address ending in @gmail.com.", "danger");
    if (!isStrongPassword(payload.password)) return toast("The password needs 10–15 characters with upper and lowercase letters, a number and a symbol. Use “Generate”.", "danger");
    const submit = $("#officerSubmit");
    submit.disabled = true;
    try {
      await api.createOfficer(payload);
    } catch (error) {
      submit.disabled = false;
      return toast(error?.message || "The account could not be created.", "danger");
    }
    toast(`${payload.full_name} can now sign in as the Student Services Officer.`);
    await render("management");
    showCredentials({ title: "Student Services Officer account created", name: payload.full_name, email: payload.email, password: payload.password });
  });
}

/* ---- Reset password ------------------------------------------------------------- */

export function resetTechnicianPassword(id, el) {
  const { name } = el.dataset;
  modal(
    `Reset password for ${name}`,
    `<p class="small muted">Set a new password. The current one stops working immediately.</p>
     <label class="form-label" for="resetPassword">New password *</label>
     ${passwordFieldMarkup({ id: "resetPassword", name: "password", autocomplete: "new-password" })}
     <button type="button" class="btn btn-sm btn-link px-0 mt-1" id="resetGenerate"><i class="bi bi-magic me-1"></i>Generate a strong password</button>
     ${passwordRulesMarkup("resetRules")}`,
    `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
     <button class="btn btn-primary" id="confirmReset" disabled>Reset password</button>`,
  );
  const input = $("#resetPassword");
  const confirm = $("#confirmReset");
  const sync = () => {
    updatePasswordRules("#resetRules", input.value);
    confirm.disabled = !isStrongPassword(input.value);
  };
  input.addEventListener("input", sync);
  $("#resetGenerate").onclick = () => fillGenerated(input, $("#appModal [data-toggle-password]"));
  confirm.onclick = async () => {
    const password = input.value;
    confirm.disabled = true;
    try {
      await api.resetPassword(id, password);
    } catch (error) {
      hideModal();
      return toast(error?.message || "The password could not be reset.", "danger");
    }
    const email = el.closest("tr")?.children[1]?.textContent.trim() || "";
    showCredentials({ title: "Password reset", name, email, password }); // replaces the dialog content in place
  };
  input.focus();
}

/* ---- Suspend / restore ------------------------------------------------------------ */

export function toggleUser(id, el) {
  const { name, status, open } = el.dataset;
  const suspend = status === "Approved";
  const openNote = suspend && Number(open) > 0
    ? `<p class="small text-warning-emphasis mb-0 mt-2"><i class="bi bi-exclamation-triangle me-1"></i>${esc(name)} still has ${open} open request${open > 1 ? "s" : ""}. Reassign them so the work does not stall.</p>`
    : "";
  modal(
    suspend ? "Suspend account?" : "Restore account?",
    suspend
      ? `<p class="mb-0"><strong>${esc(name)}</strong> will not be able to sign in until you restore the account. Their history is kept.</p>${openNote}`
      : `<p class="mb-0"><strong>${esc(name)}</strong> will be able to sign in again.</p>`,
    `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
     <button class="btn ${suspend ? "btn-danger" : "btn-success"}" id="confirmToggle">${suspend ? "Suspend" : "Restore"}</button>`,
  );
  $("#confirmToggle").onclick = async (event) => {
    event.currentTarget.disabled = true;
    try {
      await api.setAccountStatus(id, suspend ? "Suspended" : "Approved");
    } catch (error) {
      hideModal();
      return toast(error?.message || "The account could not be updated.", "danger");
    }
    hideModal();
    toast(suspend ? `${name} has been suspended.` : `${name} has been restored.`);
    render(session.page);
  };
}

/* ---- Delete a student or technician ------------------------------------------------ */

export function deleteUser(id, el) {
  const { name, role, open } = el.dataset;
  const isTech = role === "Technician";
  const openCount = Number(open) || 0;

  if (isTech && openCount > 0) { // the server refuses too; this explains why before the administrator clicks anything
    return modal(
      "Reassign their work first",
      `<p class="mb-0"><strong>${esc(name)}</strong> still has <strong>${openCount}</strong> unfinished request${openCount > 1 ? "s" : ""}.
         Reassign ${openCount > 1 ? "them" : "it"} to another technician (or close ${openCount > 1 ? "them" : "it"}), then delete this account.</p>`,
      `<button class="btn btn-primary" data-bs-dismiss="modal">OK</button>`,
    );
  }

  const keeps = isTech
    ? "Requests they already finished keep their name for the records."
    : `Their maintenance requests stay in the records${openCount ? ` (${openCount} still open — the team will keep handling ${openCount > 1 ? "them" : "it"})` : ""}.`;
  modal(
    `Delete ${isTech ? "technician" : "student"}?`,
    `<p><strong>${esc(name)}</strong> will be removed permanently and can no longer sign in.</p>
     <p class="small muted mb-0">${esc(keeps)} This cannot be undone.</p>`,
    `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
     <button class="btn btn-danger" id="confirmDelete"><i class="bi bi-trash me-1"></i>Delete</button>`,
  );
  $("#confirmDelete").onclick = async (event) => {
    event.currentTarget.disabled = true;
    try {
      await api.deleteUser(id);
    } catch (error) {
      hideModal();
      return toast(error?.message || "The account could not be deleted.", "danger");
    }
    hideModal();
    toast(`${name} has been deleted.`);
    render(session.page);
  };
}
