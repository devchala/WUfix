import { api } from "../services/api.js";
import { dataTable, pageHeading, statCard, statusBadge } from "../components/ui-parts.js";
import { OFFICER_ROLE } from "../config/constants.js";
import { esc, fullName } from "../utils/dom.js";

/** The single Student Services Officer account: created here by the Administrator (reset / suspend / delete are in the table below). */
const officerCard = (users) => {
  const officer = users.find((u) => u.role === OFFICER_ROLE);
  if (officer) {
    return `<div class="card mt-4 p-3"><div class="d-flex flex-wrap justify-content-between gap-2 align-items-center">
      <div><div class="fw-bold"><i class="bi bi-person-workspace me-2"></i>Student Services Officer</div>
      <div class="small muted">${esc(officer.full_name)} · ${esc(officer.email)} · ${esc(officer.account_status)}</div></div>
      <button class="btn btn-sm btn-outline-primary" data-action="reset-password" data-id="${officer.user_id}" data-name="${esc(officer.full_name)}"><i class="bi bi-key me-1"></i>Reset password</button>
    </div></div>`;
  }
  return `<div class="card mt-4 p-3"><div class="fw-bold mb-1"><i class="bi bi-person-workspace me-2"></i>Student Services Officer</div>
    <p class="small muted">No officer account yet. There is only one: it handles every maintenance request. The officer must choose their own password at the first sign-in.</p>
    <form id="officerForm" class="row g-2" novalidate>
      <div class="col-md-4"><input class="form-control" name="full_name" placeholder="Full name" maxlength="80" autocomplete="off" required></div>
      <div class="col-md-4"><input class="form-control" name="email" type="email" placeholder="officer@gmail.com" autocomplete="off" autocapitalize="off" required></div>
      <div class="col-md-3"><input class="form-control" name="password" type="text" placeholder="Temporary password" maxlength="15" autocomplete="off" required></div>
      <div class="col-md-1 d-grid"><button class="btn btn-primary" type="submit" title="Generate a password and fill it in first" id="officerSubmit">Create</button></div>
      <div class="col-12"><button class="btn btn-sm btn-link px-0" type="button" id="officerGenerate"><i class="bi bi-magic me-1"></i>Generate a strong password</button></div>
    </form></div>`;
};

export async function managementView(user) {
  const [users, requests] = await Promise.all([api.listUsers(), api.listRequests()]);

  // Suspend/Restore only makes sense for approved or suspended accounts, never for administrators or yourself.
  const action = (u) => {
    if (u.role === "Administrator" || u.user_id === user.user_id) return "";
    const assigned = u.open_jobs || 0; // work a technician still has to finish (counted by the server)
    const filed = u.open_filed || 0;   // requests a student still has open
    const toggle = ["Approved", "Suspended"].includes(u.account_status)
      ? `<button class="btn btn-sm ${u.account_status === "Suspended" ? "btn-outline-success" : "btn-outline-secondary"}" data-action="toggle-user" data-id="${u.user_id}"
              data-name="${esc(fullName(u))}" data-status="${esc(u.account_status)}" data-open="${assigned}">${u.account_status === "Suspended" ? "Restore" : "Suspend"}</button>`
      : "";
    const remove = ["Student", "Technician", OFFICER_ROLE].includes(u.role)
      ? ` <button class="btn btn-sm btn-outline-danger" data-action="delete-user" data-id="${u.user_id}" data-name="${esc(fullName(u))}" data-role="${u.role}" data-open="${u.role === "Technician" ? assigned : filed}"
              title="Delete ${u.role.toLowerCase()}" aria-label="Delete ${esc(fullName(u))}"><i class="bi bi-trash"></i></button>`
      : "";
    return toggle + remove;
  };

  const rows = users.map((u) => `
    <tr>
      <td class="px-3">${esc(fullName(u))}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td>
      <td>${statusBadge(u.account_status)}</td><td>${action(u)}</td>
    </tr>`).join("");

  return `
    ${pageHeading("User & Reference Management")}
    <div class="row g-3">
      <div class="col-md-4">${statCard("Total users", users.length, "bi-people", "primary")}</div>
      <div class="col-md-4">${statCard("Pending accounts", users.filter((x) => x.account_status === "Pending").length, "bi-person-exclamation", "warning")}</div>
      <div class="col-md-4">${statCard("Completed reports", requests.length, "bi-clipboard", "success")}</div>
    </div>
    ${officerCard(users)}
    <div class="card mt-4"><div class="card-header fw-bold">User accounts</div>${dataTable(["Name", "Email", "Role", "Status", "Action"], rows)}</div>`;
}
