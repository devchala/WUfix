import { api } from "../services/api.js";
import { FINISHED_STATUSES } from "../config/constants.js";
import { avatarMarkup } from "../components/avatar.js";
import { dataTable, empty, pageHeading, statCard, statusBadge } from "../components/ui-parts.js";
import { passwordFieldMarkup, passwordRulesMarkup } from "../features/shared/password-ui.js";
import { esc } from "../utils/dom.js";
import { formatDate } from "../utils/format.js";

const form = () => `
  <form id="technicianForm" class="card p-4" novalidate autocomplete="off">
    <h5 class="fw-bold mb-1">Add a technician</h5>

    <div class="mb-3">
      <label class="form-label" for="techName">Full name *</label>
      <input class="form-control" id="techName" name="full_name" required maxlength="80" autocomplete="off" placeholder="e.g. Lensa Tolera">
      <div class="invalid-feedback">Use letters only, for example “Lensa Tolera”.</div>
    </div>

    <div class="mb-3">
      <label class="form-label" for="techEmail">Gmail *</label>
      <input class="form-control" id="techEmail" name="email" type="email" required autocomplete="off" inputmode="email"
             autocapitalize="off" spellcheck="false" placeholder="technician@gmail.com">
      <div class="invalid-feedback">Use a Gmail address ending in @gmail.com.</div>
    </div>

    <div class="mb-3">
      <label class="form-label" for="techPassword">Password *</label>
      ${passwordFieldMarkup({ id: "techPassword", name: "password", autocomplete: "new-password" })}
      <button type="button" class="btn btn-sm btn-link px-0 mt-1" id="generatePassword"><i class="bi bi-magic me-1"></i>Generate a strong password</button>
      ${passwordRulesMarkup("techPasswordRules")}
      <div class="form-text">This is a temporary password: the person must choose their own at first sign-in.</div>
    </div>

    <button class="btn btn-primary w-100" id="technicianSubmit" type="submit" disabled><i class="bi bi-person-plus me-1"></i>Create technician account</button>
  </form>`;

export async function techniciansView() {
  const [technicians, requests] = await Promise.all([api.listUsers({ role: "Technician" }), api.listRequests()]);
  const openJobs = (id) => requests.filter((r) => r.technician_id === id && !FINISHED_STATUSES.includes(r.status)).length;
  const active = technicians.filter((t) => t.account_status === "Approved").length;

  const rows = technicians.map((t) => {
    const open = openJobs(t.user_id);
    const suspended = t.account_status === "Suspended";
    return `
    <tr>
      <td class="px-3"><div class="d-flex align-items-center gap-2">${avatarMarkup(t)}<div><div class="fw-semibold">${esc(t.full_name)}</div><small class="muted">Added ${esc(formatDate(t.created_at))}</small></div></div></td>
      <td>${esc(t.email)}</td>
      <td>${statusBadge(t.account_status)}</td>
      <td>${open}</td>
      <td class="text-nowrap">
        <button class="btn btn-sm btn-outline-secondary" data-action="reset-password" data-id="${t.user_id}" data-name="${esc(t.full_name)}" title="Reset password" aria-label="Reset password for ${esc(t.full_name)}"><i class="bi bi-key"></i></button>
        <button class="btn btn-sm ${suspended ? "btn-outline-success" : "btn-outline-danger"}" data-action="toggle-user" data-id="${t.user_id}"
                data-name="${esc(t.full_name)}" data-status="${esc(t.account_status)}" data-open="${open}">${suspended ? "Restore" : "Suspend"}</button>
        <button class="btn btn-sm btn-outline-danger" data-action="delete-user" data-id="${t.user_id}" data-name="${esc(t.full_name)}" data-role="Technician" data-open="${open}"
                title="Delete technician" aria-label="Delete ${esc(t.full_name)}"><i class="bi bi-trash"></i></button>
      </td>
    </tr>`;
  }).join("");

  return `
    ${pageHeading("Technicians")}
    <div class="row g-3 mb-3">
      <div class="col-6 col-lg-3">${statCard("Technicians", technicians.length, "bi-tools", "primary")}</div>
      <div class="col-6 col-lg-3">${statCard("Active", active, "bi-person-check", "success")}</div>
    </div>
    <div class="row g-3 align-items-start">
      <div class="col-xl-4 col-lg-5">${form()}</div>
      <div class="col-xl-8 col-lg-7">
        ${technicians.length
          ? dataTable(["Technician", "Gmail", "Status", "Open jobs", "Actions"], rows)
          : `<div class="card">${empty("bi-tools", "No technicians yet", "Create the first technician account with the form.")}</div>`}
      </div>
    </div>`;
}
