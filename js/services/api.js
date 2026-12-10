/**
 * API adapter — the ONLY module the UI uses to talk to "the server".
 *
 * USE_MOCK_DATA = true  → calls go to services/mock-db.js (in-memory, resets on reload).
 * USE_MOCK_DATA = false → calls go to PHP endpoints under API_BASE using fetch (cookie session + CSRF header).
 *
 * The full endpoint contract, JSON shapes, upload rules and notification rules are in docs/php-integration.md.
 * Rules the UI relies on (so the PHP side must enforce them, never the browser alone):
 *   - who the caller is always comes from the PHP session, never from a request field;
 *   - every action re-checks the caller's role and ownership;
 *   - notifications are created on the server as a side effect of the events listed in the contract.
 */
import { ApiError } from "./api-error.js";

export const USE_MOCK_DATA = true;
export const API_BASE = "/api";

export { ApiError };

/** The mock database is only downloaded in demo mode. */
const mock = USE_MOCK_DATA ? (await import("./mock-db.js")).mock : null;

/* ---- fetch helper (PHP mode) ---------------------------------------------- */

const endpoint = (resource, params = {}) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));
  const text = query.toString();
  return `${API_BASE}/${resource}.php${text ? `?${text}` : ""}`;
};

/**
 * JSON bodies are sent as application/json. Anything with files is a multipart FormData sent with POST
 * (PHP does not fill $_POST/$_FILES for multipart PUT requests, so never PUT files).
 * Errors must look like: { "error": { "code": "...", "message": "..." } } with a 4xx/5xx status.
 */
async function http(resource, { method = "GET", params, data } = {}) {
  const options = { method, credentials: "same-origin", headers: { Accept: "application/json" } };
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content;
  if (csrf) options.headers["X-CSRF-Token"] = csrf;
  if (data instanceof FormData) {
    options.body = data; // the browser sets the multipart boundary itself
  } else if (data !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(data);
  }

  let response;
  try {
    response = await fetch(endpoint(resource, params), options);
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
  login: (email, password) => USE_MOCK_DATA
    ? mock.login(email, password)
    : http("auth", { method: "POST", params: { action: "login" }, data: { email, password } }).then((r) => r.user),

  /** → current user or null. `hintUserId` is used by the mock only; PHP reads its session cookie. */
  me: (hintUserId) => USE_MOCK_DATA
    ? mock.me(hintUserId)
    : http("auth", { params: { action: "me" } }).then((r) => r.user).catch((e) => (e.status === 401 ? null : Promise.reject(e))),

  logout: () => USE_MOCK_DATA ? mock.logout() : http("auth", { method: "POST", params: { action: "logout" } }),

  /* ---- Users & registrations -------------------------------------------- */
  /** Public self-registration (Student/Staff). Creates a Pending account; notifies administrators. */
  registerUser: (data) => USE_MOCK_DATA ? mock.registerUser(data) : http("users", { method: "POST", params: { action: "register" }, data }),

  /** Administrator only. params: { status, role } */
  listUsers: (params = {}) => USE_MOCK_DATA ? mock.listUsers(params) : http("users", { params }),
  countPendingRegistrations: () => USE_MOCK_DATA ? mock.countPendingRegistrations() : http("users", { params: { status: "Pending", count: 1 } }),
  /** decision: "approve" | "reject" (reason required for reject). */
  reviewRegistration: (id, decision, reason = "") => USE_MOCK_DATA
    ? mock.reviewRegistration(id, decision, reason)
    : http("users", { method: "PUT", params: { id, action: "review" }, data: { decision, reason } }),

  listTechnicians: () => USE_MOCK_DATA ? mock.listTechnicians() : http("users", { params: { role: "Technician", status: "Approved", fields: "basic" } }),
  /** data: { full_name, email, password } — the server hashes the password with password_hash(). */
  createTechnician: (data) => USE_MOCK_DATA ? mock.createTechnician(data) : http("users", { method: "POST", params: { action: "create_technician" }, data }),
  resetPassword: (id, password) => USE_MOCK_DATA ? mock.resetPassword(id, password) : http("users", { method: "PUT", params: { id, action: "set_password" }, data: { password } }),
  /** status: "Approved" | "Suspended" */
  setAccountStatus: (id, status) => USE_MOCK_DATA ? mock.setAccountStatus(id, status) : http("users", { method: "PUT", params: { id, action: "set_status" }, data: { account_status: status } }),
  updateProfilePhoto: (file) => USE_MOCK_DATA ? mock.updateProfilePhoto(file) : http("users", { method: "POST", params: { action: "photo" }, data: form({}, { photo: file }) }),

  /* ---- Maintenance requests --------------------------------------------- */
  /** The server already limits this to what the caller may see (reporter: own, technician: assigned, admin/management: all). */
  listRequests: () => USE_MOCK_DATA ? mock.listRequests() : http("requests"),
  /** Full request incl. photos (`images`), history and completion proof; null when missing or not allowed. */
  getRequest: (id) => USE_MOCK_DATA ? mock.getRequest(id) : http("requests", { params: { id } }).catch(notFoundToNull),

  /** payload: { category, location, priority, description, latitude?, longitude? }, files: File[] (reporter photos) */
  submitRequest: (payload, files = []) => USE_MOCK_DATA
    ? mock.submitRequest(payload, files)
    : http("requests", { method: "POST", data: form(payload, { "images[]": files }) }),

  /** Administrator: { technician_id, priority } → status becomes Assigned; notifies the technician and the reporter. */
  assignRequest: (id, data) => USE_MOCK_DATA ? mock.assignRequest(id, data) : http("requests", { method: "PUT", params: { id, action: "assign" }, data }),

  /** Technician: data { status: "In Progress" | "Resolved", resolution_notes }, optional proof photo. Resolved notifies the reporter. */
  updateRequestResolution: (id, data, proofFile = null) => USE_MOCK_DATA
    ? mock.updateRequestResolution(id, data, proofFile)
    : http("requests", { method: "POST", params: { id, action: "resolution" }, data: form(data, { resolution_proof: proofFile }) }),

  closeRequest: (id) => USE_MOCK_DATA ? mock.closeRequest(id) : http("requests", { method: "PUT", params: { id, action: "close" } }),
  addFeedback: (data) => USE_MOCK_DATA ? mock.addFeedback(data) : http("feedback", { method: "POST", data }),

  /* ---- Notifications (always the signed-in user's own) -------------------- */
  listNotifications: () => USE_MOCK_DATA ? mock.listNotifications() : http("notifications"),
  markNotificationRead: (id) => USE_MOCK_DATA ? mock.markNotificationRead(id) : http("notifications", { method: "PUT", params: { id } }),
  markAllNotificationsRead: () => USE_MOCK_DATA ? mock.markAllNotificationsRead() : http("notifications", { method: "PUT", params: { action: "read_all" } }),

  /* ---- Drafts (one unsent request per reporter) --------------------------- */
  getDraft: () => USE_MOCK_DATA ? mock.getDraft() : http("drafts"),
  saveDraft: (data) => USE_MOCK_DATA ? mock.saveDraft(data) : http("drafts", { method: "PUT", data }),
  deleteDraft: () => USE_MOCK_DATA ? mock.deleteDraft() : http("drafts", { method: "DELETE" }),

  /* ---- Other ------------------------------------------------------------- */
  importDirectory: (rows) => USE_MOCK_DATA ? mock.importDirectory(rows) : http("directory", { method: "POST", data: { rows } }),
  getReferenceData: () => USE_MOCK_DATA ? mock.getReferenceData() : http("reference"),
};
