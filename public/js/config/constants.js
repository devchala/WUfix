/** Shared constants: roles, statuses, upload limits and feature flags. */
/** The single Student Services Officer account handles every maintenance request; the Administrator only manages accounts. */
export const OFFICER_ROLE = "Student Services Officer";
export const ROLES = ["Student", OFFICER_ROLE, "Administrator", "Technician", "Management"];
export const REPORTER_ROLES = ["Student"];
export const isOfficer = (role) => role === OFFICER_ROLE;
export const REQUEST_STATUSES = ["Submitted", "Under Review", "Assigned", "In Progress", "Resolved", "Closed", "Rejected"];
/** Requests in these states are finished: they can no longer be (re)assigned or worked on. */
export const FINISHED_STATUSES = ["Resolved", "Closed", "Rejected"];
export const PRIORITIES = ["Urgent", "High", "Normal", "Low"];
export const PRIORITY_RANK = { Urgent: 4, High: 3, Normal: 2, Low: 1 };

export const LIMITS = {
  maxImages: 5,
  maxImageBytes: 5 * 1024 * 1024,
  maxProfilePhotoBytes: 3 * 1024 * 1024,
  maxVideoBytes: 12 * 1024 * 1024,
  maxDescription: 1000,
};

/** Only these image types are accepted (SVG is excluded on purpose: it can carry scripts). */
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const isAllowedImage = (file) => ALLOWED_IMAGE_TYPES.includes(file?.type);
export const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
export const isAllowedVideo = (file) => ALLOWED_VIDEO_TYPES.includes(file?.type);

/** How often the bell badge checks for new notifications while the app is open. */
export const NOTIFICATION_POLL_MS = 10000;
/** Security: a signed-in person who does nothing for this long is signed out (after a one-minute warning). */
export const IDLE_LOGOUT_MS = 10 * 60 * 1000;
export const IDLE_WARNING_MS = 60 * 1000;

/** Students are the only role that submits maintenance requests. */
export const isReporter = (role) => REPORTER_ROLES.includes(role);
