/** Maps a page key (see config/role-menus.js) to the function that renders it. */
import { dashboard } from "./dashboard.js";
import { directoryView } from "./directory.js";
import { managementView } from "./management.js";
import { notificationsView } from "./notifications.js";
import { profileView } from "./profile.js";
import { registrationsView } from "./registrations.js";
import { newRequestForm } from "./request-form.js";
import { reportsView } from "./reports.js";
import { requestsView } from "./requests.js";
import { studentsView } from "./students.js";
import { techniciansView } from "./technicians.js";

export { requestDetail } from "./request-detail.js";

export const pages = {
  dashboard,
  requests: requestsView,
  "new-request": newRequestForm,
  registrations: registrationsView,
  directory: directoryView,
  management: managementView,
  technicians: techniciansView,
  students: studentsView,
  notifications: notificationsView,
  profile: profileView,
  reports: reportsView,
};
