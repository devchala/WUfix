/**
 * Business constants. They mirror public/js/config/constants.js and public/js/utils/validators.js:
 * the browser checks are for convenience, THESE are the checks that count.
 */
export const ROLES = ["Student", "Staff", "Administrator", "Technician", "Management"];
export const REPORTER_ROLES = ["Student", "Staff"];
export const ACCOUNT_STATUSES = ["Pending", "Approved", "Rejected", "Suspended"];
export const REQUEST_STATUSES = ["Submitted", "Under Review", "Assigned", "In Progress", "Resolved", "Closed", "Rejected"];
export const FINISHED_STATUSES = ["Resolved", "Closed", "Rejected"];
export const PRIORITIES = ["Urgent", "High", "Normal", "Low"];

export const NOTIFICATION_TYPES = [
  "request_submitted", "request_assigned", "request_unassigned", "request_updated",
  "status_changed", "request_resolved", "request_closed", "registration_pending",
];

export const LIMITS = {
  maxImages: 5,
  maxImageBytes: 5 * 1024 * 1024,
  maxProfilePhotoBytes: 3 * 1024 * 1024,
  maxDescription: 1000,
  maxResolutionNotes: 2000,
  maxFeedbackComment: 500,
  maxDirectoryRows: 1000, // per import: creating accounts hashes one password per student
};

export const PASSWORD_RULES = { min: 10, max: 15 };

export const DEFAULT_REFERENCE_DATA = {
  departments: ["Computer Science", "Information Technology", "Civil Engineering", "Electrical Engineering", "Business and Economics"],
  categories: ["Electrical", "Plumbing", "Furniture", "Cleaning", "Building / Structural", "Network / Internet", "Other"],
  locations: ["Main Library", "Block A", "Block B", "Female Dormitory", "Male Dormitory", "Cafeteria", "Administration Building", "Laboratory"],
};

export const SESSION_COOKIE = "wufix.sid";
export const CSRF_HEADER_VALUE = "WUfix";
