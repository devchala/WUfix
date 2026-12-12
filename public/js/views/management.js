import { api } from "../services/api.js";
import { dataTable, pageHeading, statCard, statusBadge } from "../components/ui-parts.js";
import { esc, fullName } from "../utils/dom.js";

export async function managementView(user) {
  const [users, requests] = await Promise.all([api.listUsers(), api.listRequests()]);

  // Suspend/Restore only makes sense for approved or suspended accounts, never for administrators or yourself.
  const action = (u) => {
    if (u.role === "Administrator" || u.user_id === user.user_id || !["Approved", "Suspended"].includes(u.account_status)) return "";
    const suspended = u.account_status === "Suspended";
    const open = requests.filter((r) => r.technician_id === u.user_id && !["Resolved", "Closed", "Rejected"].includes(r.status)).length;
    return `<button class="btn btn-sm ${suspended ? "btn-outline-success" : "btn-outline-secondary"}" data-action="toggle-user" data-id="${u.user_id}"
              data-name="${esc(fullName(u))}" data-status="${esc(u.account_status)}" data-open="${open}">${suspended ? "Restore" : "Suspend"}</button>`;
  };

  const rows = users.map((u) => `
    <tr>
      <td class="px-3">${esc(fullName(u))}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td>
      <td>${statusBadge(u.account_status)}</td><td>${action(u)}</td>
    </tr>`).join("");

  return `
    ${pageHeading("User & Reference Management", "Manage accounts and the reference information used by WUfix.")}
    <div class="row g-3">
      <div class="col-md-4">${statCard("Total users", users.length, "bi-people", "primary")}</div>
      <div class="col-md-4">${statCard("Pending accounts", users.filter((x) => x.account_status === "Pending").length, "bi-person-exclamation", "warning")}</div>
      <div class="col-md-4">${statCard("Total requests", requests.length, "bi-clipboard", "success")}</div>
    </div>
    <div class="card mt-4"><div class="card-header fw-bold">User accounts</div>${dataTable(["Name", "Email", "Role", "Status", "Action"], rows)}</div>`;
}
