import { api } from "../services/api.js";
import { dataTable, empty, pageHeading } from "../components/ui-parts.js";
import { esc, fullName } from "../utils/dom.js";
import { formatDate } from "../utils/format.js";

/** Subtitle text, also refreshed by features/admin/registrations.js as rows leave the list. */
export const pendingSummary = (count) =>
  count
    ? `${count} registration${count > 1 ? "s are" : " is"} waiting for review. Once you approve or reject someone, they leave this list.`
    : "Verify user details and approve or reject account requests.";

export const noPendingState = () =>
  empty("bi-person-check", "No pending registrations", "You're all caught up. New registrations awaiting review will appear here.");

const row = (u) => `
  <tr data-user-row="${u.user_id}" data-name="${esc(fullName(u))}">
    <td class="px-3"><div class="fw-semibold">${esc(fullName(u))}</div><small class="muted">Registered ${esc(formatDate(u.created_at))}</small></td>
    <td>${esc(u.email)}</td>
    <td>${esc(u.role)}<br><small>${esc(u.student_id || "—")}</small></td>
    <td>${esc(u.department || "—")}${u.year_of_study ? `<br><small class="muted">Year ${esc(u.year_of_study)}</small>` : ""}</td>
    <td><span class="badge text-bg-warning">Needs verification</span></td>
    <td class="text-nowrap">
      <button class="btn btn-sm btn-success" data-action="approve-user" data-id="${u.user_id}"><i class="bi bi-check-lg me-1"></i>Approve</button>
      <button class="btn btn-sm btn-outline-danger" data-action="reject-user" data-id="${u.user_id}">Reject</button>
    </td>
  </tr>`;

export async function registrationsView() {
  const pending = await api.listUsers({ status: "Pending" }); // approved/rejected accounts are never listed
  return `
    ${pageHeading("Registration Review", `<span id="pendingSummary">${pendingSummary(pending.length)}</span>`)}
    <div id="registrationList">
      ${pending.length
        ? dataTable(["Applicant", "Email", "Role / ID", "Department", "Directory match", "Action"], pending.map(row).join(""))
        : noPendingState()}
    </div>`;
}
