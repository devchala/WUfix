/** Shared constants: roles, statuses, upload limits and feature flags. */
export const ROLES = ["Student", "Staff", "Administrator", "Technician", "Management"];
export const REPORTER_ROLES = ["Student", "Staff"];
export const REQUEST_STATUSES = ["Submitted", "Under Review", "Assigned", "In Progress", "Resolved", "Closed", "Rejected"];
/** Requests in these states are finished: they can no longer be (re)assigned or worked on. */
export const FINISHED_STATUSES = ["Resolved", "Closed", "Rejected"];
export const PRIORITIES = ["Urgent", "High", "Normal", "Low"];
export const PRIORITY_RANK = { Urgent: 4, High: 3, Normal: 2, Low: 1 };

export const LIMITS = {
  maxImages: 5,
  maxImageBytes: 5 * 1024 * 1024,
  maxProfilePhotoBytes: 3 * 1024 * 1024,
  maxDescription: 1000,
};

/** Only these image types are accepted (SVG is excluded on purpose: it can carry scripts). */
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const isAllowedImage = (file) => ALLOWED_IMAGE_TYPES.includes(file?.type);

/** sessionStorage key that remembers *who* is signed in (never a password or hash). */
export const SESSION_KEY = "wufix_session";

/** How often the bell badge checks for new notifications while the app is open. */
export const NOTIFICATION_POLL_MS = 20000;

/**
 * Demo only: shows the demo Gmail/password list under the sign-in form.
 * Set to false (and delete js/data/demo-accounts.js) before going live.
 */
export const SHOW_DEMO_CREDENTIALS = true;

/** Students and staff are the only roles that submit maintenance requests. */
export const isReporter = (role) => REPORTER_ROLES.includes(role);
