/** Attaches listeners to whatever workspace page was just rendered. Each feature wires only its own elements. */
import { wireOfficerForm, wireTechnicianForm } from "../features/admin/accounts.js";
import { wireStudents } from "../features/admin/students.js";
import { wireDashboard } from "../features/dashboard/dashboard.js";
import { wireDirectory } from "../features/directory/csv-import.js";
import { wireNotifications } from "../features/notifications/notifications.js";
import { wireProfilePhoto } from "../features/profile/profile-photo.js";
import { wireFilters } from "../features/requests/filters.js";
import { wireRequestDetail } from "../features/requests/request-actions.js";
import { wireRequestForm } from "../features/requests/request-form.js";

export function wirePage() {
  wireRequestForm();
  wireRequestDetail();
  wireFilters();
  wireDirectory();
  wireProfilePhoto();
  wireDashboard();
  wireNotifications();
  wireTechnicianForm();
  wireOfficerForm();
  wireStudents();
}
