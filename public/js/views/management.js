import { api } from "../services/api.js";
import { dataTable, pageHeading, statCard, statusBadge } from "../components/ui-parts.js";
import { esc, fullName } from "../utils/dom.js";

export async function managementView(user) {
  const [users, requests] = await Promise.all([api.listUsers(), api.listRequests()]);

  // Suspend/Restore only makes sense for approved or suspended accounts, never for administrators or yourself.
  const unfinished = (r) => !["Resolved", "Closed", "Rejected"].includes(r.status);
  const action = (u) => {
    if (u.role === "Administrator" || u.user_id === user.user_id) return "";
    const assigned = requests.filter((r) => r.technician_id === u.user_id && unfinished(r)).length; // work a technician still has to finish
    const filed = requests.filter((r) => r.reporter_id === u.user_id && unfinished(r)).length;      // requests a student still has open
    const toggle = ["Approved", "Suspended"].includes(u.account_status)
      ? `<button class="btn btn-sm ${u.account_status === "Suspended" ? "btn-outline-success" : "btn-outline-secondary"}" data-action="toggle-user" data-id="${u.user_id}"
              data-name="${esc(fullName(u))}" data-status="${esc(u.account_status)}" data-open="${assigned}">${u.account_status === "Suspended" ? "Restore" : "Suspend"}</button>`
      : "";
    const remove = ["Student", "Technician"].includes(u.role)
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
      <div class="col-md-4">${statCard("Total requests", requests.length, "bi-clipboard", "success")}</div>
    </div>
    <div class="card mt-4"><div class="card-header fw-bold">User accounts</div>${dataTable(["Name", "Email", "Role", "Status", "Action"], rows)}</div>`;
}
