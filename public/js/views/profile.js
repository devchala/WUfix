import { avatarMarkup } from "../components/avatar.js";
import { pageHeading } from "../components/ui-parts.js";
import { esc } from "../utils/dom.js";

const readonlyField = (label, value, col = "col-md-6") =>
  `<div class="${col}"><label class="form-label">${label}</label><input class="form-control" value="${esc(value)}" readonly></div>`;

export async function profileView(user) {
  // Accounts created by an administrator only have a full name: split it into first / middle / last.
  const parts = String(user.full_name || "").split(" ").filter(Boolean);
  const first = user.first_name || parts[0] || "";
  const last = user.last_name || (parts.length > 1 ? parts[parts.length - 1] : "");
  const middle = user.middle_name ?? parts.slice(1, -1).join(" ");

  return `
    ${pageHeading("My Profile", "Your account information is managed by the administrator. You can update only your profile picture.")}
    <div class="card p-4">
      <div class="d-flex align-items-center gap-3 mb-4">
        ${avatarMarkup(user, "profile-avatar")}
        <div>
          <h5 class="mb-1">${esc(user.full_name)}</h5>
          <div class="muted">${esc(user.role)} · ${esc(user.email)}</div>
          <label class="btn btn-sm btn-outline-primary mt-2" for="profilePhoto"><i class="bi bi-camera me-1"></i>Add / change profile picture</label>
          <input class="visually-hidden" type="file" id="profilePhoto" accept="image/png,image/jpeg,image/webp">
        </div>
      </div>
      <div class="alert alert-info small">
        <i class="bi bi-lock me-2"></i>Your name, ID, email, department, year of study, and account role are read-only. Contact the administrator if any account information needs correction.
      </div>
      <div class="row g-3">
        ${readonlyField("First name", first, "col-md-4")}
        ${readonlyField("Middle name", middle, "col-md-4")}
        ${readonlyField("Last name", last, "col-md-4")}
        ${readonlyField("Personal Gmail", user.email)}
        ${readonlyField("Account role", user.role)}
        ${readonlyField("ID", user.student_id || user.user_id || "—")}
        ${readonlyField("Department", user.department || "—")}
        ${readonlyField("Year of study", user.year_of_study || "—")}
      </div>
    </div>`;
}
