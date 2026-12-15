/**
 * Administrator: add a student, and browse/search the student list (searching and paging happen in the browser,
 * so even thousands of students stay quick: only 15 rows are drawn at a time).
 */
import { api } from "../../services/api.js";
import { render } from "../../core/router.js";
import { avatarMarkup } from "../../components/avatar.js";
import { dataTable, empty, statusBadge } from "../../components/ui-parts.js";
import { FINISHED_STATUSES } from "../../config/constants.js";
import { updatePasswordRules } from "../shared/password-ui.js";
import { fillGenerated, showCredentials } from "./accounts.js";
import { $, esc } from "../../utils/dom.js";
import { toast } from "../../utils/ui.js";
import {
  isGmail, isStrongPassword, isValidPersonName, isValidStudentId, normalizeEmail, normalizeName, normalizeStudentId,
} from "../../utils/validators.js";

const PAGE_SIZE = 15;
let students = [];
let openByStudent = new Map();
let query = "";
let page = 1;

/** Called by the page before it renders; keeps the search words and page number when the list is refreshed. */
export function initStudentList(list, requests) {
  students = [...list].sort((a, b) => b.user_id - a.user_id); // newest first, so a student you just added is on the first page
  openByStudent = new Map();
  for (const r of requests) {
    if (!FINISHED_STATUSES.includes(r.status)) openByStudent.set(r.reporter_id, (openByStudent.get(r.reporter_id) || 0) + 1);
  }
}

const matches = (s, words) => {
  const hay = `${s.full_name} ${s.student_id || ""} ${s.email} ${s.department || ""}`.toLowerCase();
  return words.every((w) => hay.includes(w));
};
const filtered = () => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length ? students.filter((s) => matches(s, words)) : students;
};

const row = (s) => {
  const suspended = s.account_status === "Suspended";
  const open = openByStudent.get(s.user_id) || 0;
  const name = esc(s.full_name);
  return `
    <tr>
      <td class="px-3"><div class="d-flex align-items-center gap-2">${avatarMarkup(s)}<div><div class="fw-semibold">${name}</div><small class="muted">${esc(s.student_id || "—")}</small></div></div></td>
      <td>${esc(s.email)}</td>
      <td>${esc(s.department || "—")}${s.year_of_study ? `<br><small class="muted">Year ${esc(s.year_of_study)}</small>` : ""}</td>
      <td>${statusBadge(s.account_status)}</td>
      <td class="text-nowrap">
        <button class="btn btn-sm btn-outline-secondary" data-action="reset-password" data-id="${s.user_id}" data-name="${name}" title="Reset password" aria-label="Reset password for ${name}"><i class="bi bi-key"></i></button>
        ${["Approved", "Suspended"].includes(s.account_status)
          ? `<button class="btn btn-sm ${suspended ? "btn-outline-success" : "btn-outline-secondary"}" data-action="toggle-user" data-id="${s.user_id}" data-name="${name}" data-status="${esc(s.account_status)}" data-open="0">${suspended ? "Restore" : "Suspend"}</button>`
          : ""}
        <button class="btn btn-sm btn-outline-danger" data-action="delete-user" data-id="${s.user_id}" data-name="${name}" data-role="Student" data-open="${open}" title="Delete student" aria-label="Delete ${name}"><i class="bi bi-trash"></i></button>
      </td>
    </tr>`;
}

function tableMarkup() {
  const list = filtered();
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  page = Math.min(page, pages);
  const from = (page - 1) * PAGE_SIZE;
  const shown = list.slice(from, from + PAGE_SIZE);

  const table = !students.length
    ? `<div class="card">${empty("bi-mortarboard", "No students yet", "Add the first student with the form, or use Bulk Student Import.")}</div>`
    : !list.length
      ? `<div class="card">${empty("bi-search", "No matching students", "Try a different name, student ID, Gmail or department.")}</div>`
      : dataTable(["Student", "Gmail", "Department", "Status", "Actions"], shown.map(row).join(""));

  const pager = list.length > PAGE_SIZE
    ? `<div class="d-flex align-items-center justify-content-between mt-3 flex-wrap gap-2">
         <small class="muted">Showing ${from + 1}–${from + shown.length} of ${list.length}</small>
         <div class="btn-group">
           <button class="btn btn-sm btn-outline-secondary" data-student-page="${page - 1}" ${page <= 1 ? "disabled" : ""}><i class="bi bi-chevron-left"></i> Previous</button>
           <span class="btn btn-sm btn-light disabled">Page ${page} of ${pages}</span>
           <button class="btn btn-sm btn-outline-secondary" data-student-page="${page + 1}" ${page >= pages ? "disabled" : ""}>Next <i class="bi bi-chevron-right"></i></button>
         </div>
       </div>`
    : "";
  return table + pager;
}

export const studentListMarkup = () => `
  <div class="input-group mb-3">
    <span class="input-group-text"><i class="bi bi-search"></i></span>
    <input class="form-control" id="studentSearch" type="search" placeholder="Search by name, student ID, Gmail or department" value="${esc(query)}" aria-label="Search students" autocomplete="off">
  </div>
  <div id="studentTable">${tableMarkup()}</div>`;

const mark = (input, ok) => {
  input.classList.toggle("is-invalid", input.value !== "" && !ok);
  input.classList.toggle("is-valid", input.value !== "" && ok);
};

function wireStudentForm() {
  const form = $("#studentForm");
  if (!form) return;
  const f = form.elements;
  const submit = $("#studentSubmit");

  const validate = () => {
    const namesOk = ["first_name", "middle_name", "last_name"].map((n) => { const ok = isValidPersonName(f[n].value); mark(f[n], ok); return ok; });
    const idOk = isValidStudentId(f.student_id.value);
    const emailOk = isGmail(f.email.value);
    mark(f.student_id, idOk);
    mark(f.email, emailOk);
    updatePasswordRules("#stuPasswordRules", f.password.value);
    submit.disabled = !(namesOk.every(Boolean) && idOk && emailOk && f.department.value.trim() && f.year_of_study.value && isStrongPassword(f.password.value));
  };
  form.addEventListener("input", validate);
  form.addEventListener("change", validate);
  $("#generateStudentPassword").addEventListener("click", () => fillGenerated(f.password, form.querySelector("[data-toggle-password]")));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const payload = {
      first_name: normalizeName(f.first_name.value), middle_name: normalizeName(f.middle_name.value), last_name: normalizeName(f.last_name.value),
      student_id: normalizeStudentId(f.student_id.value), email: normalizeEmail(f.email.value),
      department: f.department.value.trim(), year_of_study: f.year_of_study.value, password: f.password.value,
    };
    const fullName = [payload.first_name, payload.middle_name, payload.last_name].join(" ");
    submit.disabled = true;
    submit.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Adding…';
    try {
      await api.createStudent(payload);
    } catch (error) {
      submit.innerHTML = '<i class="bi bi-person-plus me-1"></i>Add student';
      validate();
      return toast(error?.message || "The student could not be added.", "danger");
    }
    toast(`${fullName} can now sign in as a student.`);
    query = ""; // show the whole list again so the new student is visible
    page = 1;
    await render("students"); // refreshes the list and clears the form (and the password with it)
    showCredentials({ title: "Student account created", name: fullName, email: payload.email, password: payload.password });
  });
  validate();
}

function wireStudentList() {
  const search = $("#studentSearch");
  const table = $("#studentTable");
  if (!search || !table) return;
  let timer;
  const redraw = () => { table.innerHTML = tableMarkup(); };
  search.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => { query = search.value; page = 1; redraw(); }, 150);
  });
  table.addEventListener("click", (event) => {
    const button = event.target.closest("[data-student-page]");
    if (!button || button.disabled) return;
    page = Number(button.dataset.studentPage);
    redraw();
  });
}

export function wireStudents() {
  wireStudentForm();
  wireStudentList();
}
