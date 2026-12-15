/**
 * API adapter — the ONLY module the UI uses to talk to the WUfix server (Node.js + Express + MongoDB).
 *
 * Every function below calls one REST endpoint under API_BASE; the full list, JSON shapes and rules are in docs/api-reference.md.
 * Rules the UI relies on (the server enforces them, never the browser alone):
 *   - who the caller is comes from the server-side session cookie, never from a request field;
 *   - every action re-checks the caller's role and ownership;
 *   - notifications are created on the server as a side effect of business events.
 */
import { ApiError } from "./api-error.js";

export const API_BASE = "/api";

export { ApiError };

/** Sent on every call; the server refuses state-changing requests without it (CSRF protection). */
const CSRF_HEADER = { "X-Requested-With": "WUfix" };

const endpoint = (path, params = {}) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));
  const text = query.toString();
  return `${API_BASE}/${path}${text ? `?${text}` : ""}`;
};

/**
 * JSON bodies are sent as application/json; anything with files is a multipart FormData.
 * Errors from the server look like { "error": { "code": "...", "message": "..." } } with a 4xx/5xx status.
 */
async function http(path, { method = "GET", params, data } = {}) {
  const options = { method, credentials: "same-origin", headers: { Accept: "application/json", ...CSRF_HEADER } };
  if (data instanceof FormData) {
    options.body = data; // the browser sets the multipart boundary itself
  } else if (data !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(data);
  }

  let response;
  try {
    response = await fetch(endpoint(path, params), options);
  } catch {
    throw new ApiError("Cannot reach the server. Check your connection and try again.", { status: 0, code: "network" });
  }
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(body?.error?.message || "The request could not be completed.", { status: response.status, code: body?.error?.code || "error" });
  }
  return body;
}

const notFoundToNull = (error) => {
  if (error instanceof ApiError && error.status === 404) return null;
  throw error;
};

const form = (fields, files = {}) => {
  const body = new FormData();
  Object.entries(fields).forEach(([key, value]) => { if (value !== undefined && value !== null) body.append(key, value); });
  Object.entries(files).forEach(([key, list]) => [].concat(list || []).forEach((file) => body.append(key, file, file.name)));
  return body;
};

/* ==========================================================================
   Public API
   ========================================================================== */
export const api = {
  /* ---- Authentication ---------------------------------------------------- */
  /** → user object (never contains a password or hash). Throws ApiError with code invalid_credentials | account_pending | account_rejected | account_suspended. */
  login: (email, password) => http("auth/login", { method: "POST", data: { email, password } }).then((r) => r.user),

  /** → current user or null. The server recognises the person by the session cookie. */
  me: () => http("auth/me").then((r) => r.user).catch((e) => (e.status === 401 ? null : Promise.reject(e))),

  logout: () => http("auth/logout", { method: "POST" }),

  /** Replaces the password (required on the first sign-in after an administrator set it). → updated user. Errors: wrong_password | same_password | 422 policy. */
  changePassword: (current_password, new_password) =>
    http("auth/change-password", { method: "POST", data: { current_password, new_password } }).then((r) => r.user),

  /* ---- Users & registrations -------------------------------------------- */
  /** Public self-registration (Student/Staff). Creates a Pending account; notifies administrators. */
  registerUser: (data) => http("users/register", { method: "POST", data }),

  /** Administrator only. params: { status, role } */
  listUsers: (params = {}) => http("users", { params }),
  countPendingRegistrations: () => http("users", { params: { status: "Pending", count: 1 } }),
  /** decision: "approve" | "reject" (reason required for reject). */
  reviewRegistration: (id, decision, reason = "") => http(`users/${id}/review`, { method: "PUT", data: { decision, reason } }),

  listTechnicians: () => http("users", { params: { role: "Technician", status: "Approved", fields: "basic" } }),
  /** data: { full_name, email, password } — the server hashes the password (bcrypt). */
  createTechnician: (data) => http("users/technicians", { method: "POST", data }),
  /** data: { first_name, middle_name, last_name, email, student_id, department, year_of_study, password } — an approved student account. */
  createStudent: (data) => http("users/students", { method: "POST", data }),
  /** Permanently removes a Student or Technician account (their requests stay in the records). */
  deleteUser: (id) => http(`users/${id}`, { method: "DELETE" }),
  resetPassword: (id, password) => http(`users/${id}/password`, { method: "PUT", data: { password } }),
  /** status: "Approved" | "Suspended" */
  setAccountStatus: (id, status) => http(`users/${id}/status`, { method: "PUT", data: { account_status: status } }),
  updateProfilePhoto: (file) => http("users/photo", { method: "POST", data: form({}, { photo: file }) }),

  /* ---- Maintenance requests --------------------------------------------- */
  /** The server already limits this to what the caller may see (reporter: own, technician: assigned, admin/management: all). */
  listRequests: () => http("requests"),
  /** Full request incl. photos (`images`), history and completion proof; null when missing or not allowed. */
  getRequest: (id) => http(`requests/${encodeURIComponent(id)}`).catch(notFoundToNull),

  /** payload: { category, location, priority, description, latitude?, longitude? }, files: File[] (reporter photos) */
  submitRequest: (payload, files = []) => http("requests", { method: "POST", data: form(payload, { images: files }) }),

  /** Administrator: { technician_id, priority } → status becomes Assigned; notifies the technician and the reporter. */
  assignRequest: (id, data) => http(`requests/${id}/assign`, { method: "PUT", data }),

  /** Technician: data { status: "In Progress" | "Resolved", resolution_notes }, optional proof photo. Resolved notifies the reporter. */
  updateRequestResolution: (id, data, proofFile = null) =>
    http(`requests/${id}/resolution`, { method: "POST", data: form(data, { resolution_proof: proofFile }) }),

  closeRequest: (id) => http(`requests/${id}/close`, { method: "PUT" }),
  addFeedback: (data) => http("feedback", { method: "POST", data }),

  /* ---- Notifications (always the signed-in user's own) -------------------- */
  listNotifications: () => http("notifications"),
  markNotificationRead: (id) => http(`notifications/${id}`, { method: "PUT" }),
  markAllNotificationsRead: () => http("notifications/read-all", { method: "PUT" }),

  /* ---- Drafts (one unsent request per reporter) --------------------------- */
  getDraft: () => http("drafts"),
  saveDraft: (data) => http("drafts", { method: "PUT", data }),
  deleteDraft: () => http("drafts", { method: "DELETE" }),

  /* ---- Other ------------------------------------------------------------- */
  /** Bulk import: adds every row to the directory and creates an approved account for rows with a Gmail. → { imported, created, directory_only, skipped[], credentials[] } */
  importDirectory: (rows) => http("directory", { method: "POST", data: { rows } }),
  /** Excel (.xlsx) → the server unpacks it safely and returns { rows, columns, missing } with the standard column names. */
  parseDirectoryFile: (file) => http("directory/parse", { method: "POST", data: form({}, { file }) }),
  getReferenceData: () => http("reference"),
};
