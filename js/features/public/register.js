/** Registration form: live validation (Gmail, WU + 7-digit ID, 10–15 character password) and submission. */
import { api } from "../../services/api.js";
import { showPublic } from "../../core/router.js";
import { $ } from "../../utils/dom.js";
import { toast } from "../../utils/ui.js";
import {
  PASSWORD_RULES, STUDENT_ID_HINT, isGmail, isStrongPassword, isValidStudentId,
  normalizeEmail, normalizeStudentId, passwordScore,
} from "../../utils/validators.js";
import { updatePasswordRules } from "../shared/password-ui.js";
import { showLoginAlert } from "./login.js";

const STRENGTH_BARS = ["bg-danger", "bg-danger", "bg-warning", "bg-info", "bg-success"];
const STRENGTH_LABELS = ["Very weak", "Weak", "Fair", "Good", "Strong password"];

/** Marks a field valid/invalid only once the user has typed something. */
function mark(input, ok) {
  if (!input) return;
  input.classList.toggle("is-invalid", input.value !== "" && !ok);
  input.classList.toggle("is-valid", input.value !== "" && ok);
}

export function wireRegisterForm() {
  const form = $("#registerForm");
  if (!form) return;
  const { role, student_id: studentId, password, confirm_password: confirm, email } = form.elements;
  const studentFields = $("#studentFields");

  role.addEventListener("change", () => {
    const student = role.value === "Student";
    studentFields.hidden = !student;
    studentFields.querySelectorAll("input,select").forEach((field) => { field.required = student; });
    validate();
  });

  // Student IDs are always stored in capitals: wu1234567 → WU1234567
  studentId.addEventListener("input", () => {
    const start = studentId.selectionStart;
    studentId.value = normalizeStudentId(studentId.value);
    studentId.setSelectionRange(start, start);
  });

  form.addEventListener("input", validate);
  form.addEventListener("change", validate);
  form.addEventListener("submit", submitRegistration);

  function validate() {
    const isStudent = role.value === "Student";
    const score = passwordScore(password.value);

    mark(email, isGmail(email.value));
    if (isStudent) mark(studentId, isValidStudentId(studentId.value));
    mark(confirm, confirm.value === password.value);

    const bar = $("#passwordStrengthBar");
    bar.style.width = `${score * 25}%`;
    bar.className = `progress-bar ${STRENGTH_BARS[score]}`;
    $("#passwordStrengthText").textContent = password.value
      ? STRENGTH_LABELS[score]
      : `Use ${PASSWORD_RULES.min}–${PASSWORD_RULES.max} characters with upper/lowercase, a number and a symbol.`;
    updatePasswordRules("#passwordRules", password.value);

    $("#registerSubmit").disabled = !(
      form.checkValidity() &&
      isGmail(email.value) &&
      (!isStudent || isValidStudentId(studentId.value)) &&
      isStrongPassword(password.value) &&
      password.value === confirm.value
    );
  }
  validate();
}

async function submitRegistration(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;

  const data = Object.fromEntries(new FormData(form));
  const isStudent = data.role === "Student";

  if (!isGmail(data.email)) return toast("Please use a personal Gmail address.", "danger");
  if (isStudent && !isValidStudentId(data.student_id)) return toast(`Student ID must be ${STUDENT_ID_HINT}.`, "danger");
  if (!isStrongPassword(data.password)) {
    return toast(`Password must be ${PASSWORD_RULES.min}–${PASSWORD_RULES.max} characters with upper/lowercase, a number and a symbol.`, "danger");
  }
  if (data.password !== data.confirm_password) return toast("The passwords do not match.", "danger");

  const submit = $("#registerSubmit");
  submit.disabled = true;
  submit.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Submitting…';

  try {
    // The server checks duplicates, hashes the password and notifies the administrators.
    // Staff accounts carry no student fields, even if they were typed before switching the account type.
    await api.registerUser({
      role: data.role,
      first_name: data.first_name,
      middle_name: data.middle_name,
      last_name: data.last_name,
      email: normalizeEmail(data.email),
      password: data.password,
      ...(isStudent ? { student_id: normalizeStudentId(data.student_id), department: data.department, year_of_study: data.year_of_study } : {}),
    });
  } catch (error) {
    submit.disabled = false;
    submit.textContent = "Submit registration";
    return toast(error?.message || "Registration failed. Please try again.", "danger");
  }

  await showPublic("login");
  $("#loginEmail").value = normalizeEmail(data.email);
  showLoginAlert("Registration submitted. An administrator will review it; you can sign in as soon as it is approved.", "success");
}
