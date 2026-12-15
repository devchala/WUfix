/**
 * Sidebar navigation definitions for every user role.
 * Each entry is [group label, page key, Bootstrap icon, link label].
 */

export const roleMenus = {
  Student: [
    ["OVERVIEW", "dashboard", "speedometer2", "Dashboard"],
    ["WORKSPACE", "new-request", "plus-circle", "Submit Request"],
    ["WORKSPACE", "requests", "clipboard2-check", "My Requests"],
    ["ACCOUNT", "notifications", "bell", "Notifications"],
    ["ACCOUNT", "profile", "person", "My Profile"],
  ],
  Staff: [
    ["OVERVIEW", "dashboard", "speedometer2", "Dashboard"],
    ["WORKSPACE", "new-request", "plus-circle", "Submit Request"],
    ["WORKSPACE", "requests", "clipboard2-check", "My Requests"],
    ["ACCOUNT", "notifications", "bell", "Notifications"],
    ["ACCOUNT", "profile", "person", "My Profile"],
  ],
  Administrator: [
    ["OVERVIEW", "dashboard", "speedometer2", "Dashboard"],
    ["REGISTRATION", "registrations", "person-check", "Registration Review"],
    [
      "REGISTRATION",
      "directory",
      "file-earmark-spreadsheet",
      "Bulk Student Import",
    ],
    ["OPERATIONS", "requests", "clipboard2-check", "All Requests"],
    ["OPERATIONS", "technicians", "person-gear", "Technicians"],
    ["OPERATIONS", "students", "mortarboard", "Students"],
    ["OPERATIONS", "management", "sliders", "Users & Reference Data"],
    ["ACCOUNT", "notifications", "bell", "Notifications"],
    ["ACCOUNT", "profile", "person", "My Profile"],
  ],
  Technician: [
    ["OVERVIEW", "dashboard", "speedometer2", "Dashboard"],
    ["WORKSPACE", "requests", "wrench-adjustable", "My Assigned Requests"],
    ["ACCOUNT", "notifications", "bell", "Notifications"],
    ["ACCOUNT", "profile", "person", "My Profile"],
  ],
  Management: [
    ["OVERVIEW", "dashboard", "speedometer2", "Dashboard"],
    ["REPORTING", "reports", "bar-chart", "Maintenance Reports"],
    ["ACCOUNT", "notifications", "bell", "Notifications"],
    ["ACCOUNT", "profile", "person", "My Profile"],
  ],
};

/** Pages a role may open that are not shown in its sidebar (e.g. dashboard cards link to "requests"). */
const extraPages = { Management: ["requests"] };

/** True when the given role may open the given page key. */
export const canAccess = (role, page) =>
  (roleMenus[role] || roleMenus.Student).some(([, key]) => key === page) ||
  (extraPages[role] || []).includes(page);
