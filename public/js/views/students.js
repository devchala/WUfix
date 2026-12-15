import { api } from "../services/api.js";
import { pageHeading, statCard } from "../components/ui-parts.js";
import { passwordFieldMarkup, passwordRulesMarkup } from "../features/shared/password-ui.js";
import { initStudentList, studentListMarkup } from "../features/admin/students.js";
import { esc } from "../utils/dom.js";

const form = (departments) => `
  <form id="studentForm" class="card p-4" novalidate autocomplete="off">
    <h5 class="fw-bold mb-1">Add a student</h5>

    <div class="row g-2 mb-3">
      <div class="col-12"><label class="form-label" for="stuFirst">First name *</label>
        <input class="form-control" id="stuFirst" name="first_name" required maxlength="80" autocomplete="off" placeholder="e.g. Mekdes">
        <div class="invalid-feedback">Letters only.</div></div>
      <div class="col-sm-6"><label class="form-label" for="stuMiddle">Middle name *</label>
        <input class="form-control" id="stuMiddle" name="middle_name" required maxlength="80" autocomplete="off" placeholder="e.g. Tesfaye">
        <div class="invalid-feedback">Letters only.</div></div>
      <div class="col-sm-6"><label class="form-label" for="stuLast">Last name *</label>
        <input class="form-control" id="stuLast" name="last_name" required maxlength="80" autocomplete="off" placeholder="e.g. Bekele">
        <div class="invalid-feedback">Letters only.</div></div>
    </div>

    <div class="mb-3">
      <label class="form-label" for="stuId">Student ID *</label>
      <input class="form-control" id="stuId" name="student_id" required maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="WU1234567">
      <div class="invalid-feedback">WU followed by exactly 7 digits.</div>
    </div>

    <div class="mb-3">
      <label class="form-label" for="stuEmail">Gmail *</label>
      <input class="form-control" id="stuEmail" name="email" type="email" required autocomplete="off" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="student@gmail.com">
      <div class="invalid-feedback">Use a Gmail address ending in @gmail.com.</div>
    </div>

    <div class="row g-2 mb-3">
      <div class="col-sm-8"><label class="form-label" for="stuDept">Department *</label>
        <input class="form-control" id="stuDept" name="department" required maxlength="100" autocomplete="off" list="stuDeptList" placeholder="e.g. Computer Science">
        <datalist id="stuDeptList">${departments.map((d) => `<option value="${esc(d)}"></option>`).join("")}</datalist></div>
      <div class="col-sm-4"><label class="form-label" for="stuYear">Year *</label>
        <select class="form-select" id="stuYear" name="year_of_study" required>
          <option value="">Year</option>${[1, 2, 3, 4, 5, 6].map((y) => `<option value="${y}">${y}</option>`).join("")}
        </select></div>
    </div>

    <div class="mb-3">
      <label class="form-label" for="stuPassword">Password *</label>
      ${passwordFieldMarkup({ id: "stuPassword", name: "password", autocomplete: "new-password" })}
      <button type="button" class="btn btn-sm btn-link px-0 mt-1" id="generateStudentPassword"><i class="bi bi-magic me-1"></i>Generate a strong password</button>
      ${passwordRulesMarkup("stuPasswordRules")}
      <div class="form-text">This is a temporary password: the person must choose their own at first sign-in.</div>
    </div>

    <button class="btn btn-primary w-100" id="studentSubmit" type="submit" disabled><i class="bi bi-person-plus me-1"></i>Add student</button>
  </form>`;

export async function studentsView() {
  const [users, requests, reference] = await Promise.all([api.listUsers({ role: "Student" }), api.listRequests(), api.getReferenceData()]);
  // Pending registrations are reviewed on the Registration Review page, so they are not listed here.
  const students = users.filter((u) => u.account_status !== "Pending");
  initStudentList(students, requests);

  const active = students.filter((s) => s.account_status === "Approved").length;
  const suspended = students.filter((s) => s.account_status === "Suspended").length;

  return `
    ${pageHeading("Students")}
    <div class="row g-3 mb-3">
      <div class="col-6 col-lg-3">${statCard("Students", students.length, "bi-mortarboard", "primary")}</div>
      <div class="col-6 col-lg-3">${statCard("Active", active, "bi-person-check", "success")}</div>
      <div class="col-6 col-lg-3">${statCard("Suspended", suspended, "bi-person-slash", "warning")}</div>
    </div>
    <div class="row g-3 align-items-start">
      <div class="col-xl-4 col-lg-5">${form(reference.departments || [])}</div>
      <div class="col-xl-8 col-lg-7">${studentListMarkup()}</div>
    </div>`;
}
