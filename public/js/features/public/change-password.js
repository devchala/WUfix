/**
 * Forced password change. Shown instead of the dashboard when the signed-in account still uses a password that an
 * administrator chose (new student/technician account or a reset). The server refuses every other request until it is changed.
 */
import { render, showPublic } from "../../core/router.js";
import { refreshBadges } from "../../core/shell.js";
import { session } from "../../core/state.js";
import { auth } from "../../services/auth.js";
import { $ } from "../../utils/dom.js";
import { toast } from "../../utils/ui.js";
import { isStrongPassword, PASSWORD_RULES } from "../../utils/validators.js";
import { updatePasswordRules } from "../shared/password-ui.js";
import { resetClientSession } from "./logout.js";

function showAlert(message) {
  const box = $("#changeAlert");
  if (!box) return;
  $("#changeAlertText").textContent = message;
  box.hidden = false;
}
const clearAlert = () => { const box = $("#changeAlert"); if (box) box.hidden = true; };

export function wireChangePasswordForm() {
  const form = $("#changePasswordForm");
  if (!form) return;
  $(".auth-top-nav")?.remove(); // nothing else is available until the password is changed
  const { current_password: current, new_password: next, confirm_password: confirm } = form.elements;
  const submit = $("#changeSubmit");

  function validate() {
    updatePasswordRules("#changeRules", next.value);
    const match = confirm.value === next.value;
    confirm.classList.toggle("is-invalid", confirm.value !== "" && !match);
    confirm.classList.toggle("is-valid", confirm.value !== "" && match);
    submit.disabled = !(current.value && isStrongPassword(next.value) && match && next.value !== current.value);
  }
  form.addEventListener("input", () => { clearAlert(); validate(); });
  validate();
  if (matchMedia("(pointer: fine)").matches) current.focus();

  $("#changeSignOut").onclick = async () => {
    await auth.logout().catch(() => {});
    resetClientSession();
    showPublic("home", { mode: "replace" });
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    if (next.value === current.value) return showAlert("Choose a new password that is different from the temporary one.");
    if (!isStrongPassword(next.value)) return showAlert(`The password must be ${PASSWORD_RULES.min}–${PASSWORD_RULES.max} characters with upper and lowercase letters, a number and a symbol.`);

    submit.disabled = true;
    submit.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving…';
    try {
      session.user = await auth.changePassword(current.value, next.value);
    } catch (error) {
      submit.innerHTML = "Save and continue";
      current.value = error?.code === "wrong_password" ? "" : current.value;
      validate();
      return showAlert(error?.message || "The password could not be changed. Please try again.");
    }
    toast("Your password was changed.", "success");
    await render("dashboard");
    refreshBadges();
  });
}
