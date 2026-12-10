/**
 * In-memory "server" used while USE_MOCK_DATA is true (see services/api.js).
 *
 * It behaves like the PHP backend will: it authenticates, checks the signed-in user's role on every call,
 * validates input again, and creates notifications as a side effect of business events. The UI never creates
 * notifications itself — it only calls api.* — so the same rules must be implemented in PHP (docs/php-integration.md).
 *
 * Data lives in memory and resets when the page is reloaded. Delete this file when the PHP API is live.
 */
import { demoUsers, demoRequests, demoNotifications, departments, categories, locations } from "../data/mock-data.js";
import { demoAccounts, pendingDemoAccount } from "../data/demo-accounts.js";
import { FINISHED_STATUSES, LIMITS, PRIORITIES, isAllowedImage, isReporter } from "../config/constants.js";
import {
  PASSWORD_RULES, isGmail, isStrongPassword, isValidPersonName, isValidStudentId,
  normalizeEmail, normalizeName, normalizeStudentId,
} from "../utils/validators.js";
import { ApiError } from "./api-error.js";
import { hashPassword, newSalt } from "./mock-crypto.js";

const db = {
  users: structuredClone(demoUsers),
  requests: structuredClone(demoRequests),
  notifications: structuredClone(demoNotifications),
  departments: [...departments],
  categories: [...categories],
  locations: [...locations],
  directory: [],
  feedback: [],
  drafts: [],
};
let sessionUserId = null; // the PHP equivalent is $_SESSION['user_id']

/* ---- Helpers ------------------------------------------------------------- */

const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));
const nowIso = () => new Date().toISOString();
const fail = (message, status = 400, code = "invalid") => { throw new ApiError(message, { status, code }); };
const nextId = (list, key) => list.reduce((max, item) => Math.max(max, Number(item[key]) || 0), 0) + 1;
const findUser = (id) => db.users.find((u) => String(u.user_id) === String(id));
const findRequest = (id) => db.requests.find((r) => String(r.request_id) === String(id));

/** Never let a hash or salt leave the "server". */
function publicUser(user) {
  if (!user) return null;
  const { password_hash, password_salt, ...safe } = user;
  return structuredClone(safe);
}

const currentUser = () => db.users.find((u) => u.user_id === sessionUserId && u.account_status === "Approved") || null;

function requireUser(...roles) {
  const user = currentUser();
  if (!user) fail("Please sign in to continue.", 401, "unauthenticated");
  if (roles.length && !roles.includes(user.role)) fail("You do not have permission to do that.", 403, "forbidden");
  return user;
}

async function setPassword(user, password) {
  user.password_salt = newSalt();
  user.password_hash = await hashPassword(password, user.password_salt);
}

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, type: file.type, size: file.size, url: reader.result });
    reader.onerror = () => reject(new ApiError("The image could not be read.", { status: 400, code: "bad_file" }));
    reader.readAsDataURL(file);
  });

function checkImage(file, label = "Image") {
  if (!isAllowedImage(file)) fail(`${label}: only JPG, PNG or WEBP images are accepted.`, 422, "bad_file");
  if (file.size > LIMITS.maxImageBytes) fail(`${label}: the image is larger than 5 MB.`, 422, "bad_file");
}

/* ---- Notifications (server-side rules) ------------------------------------ */

function notify(recipientId, { type, message, request_id = null }) {
  if (recipientId == null) return;
  db.notifications.unshift({
    notification_id: nextId(db.notifications, "notification_id"),
    recipient_id: recipientId, request_id, type, message, is_read: false, created_at: nowIso(),
  });
}
const notifyRole = (role, payload) =>
  db.users.filter((u) => u.role === role && u.account_status === "Approved").forEach((u) => notify(u.user_id, payload));

/* ---- Requests: visibility & shaping ---------------------------------------- */

function canSee(user, request) {
  if (user.role === "Administrator" || user.role === "Management") return true;
  if (user.role === "Technician") return request.technician_id === user.user_id;
  return request.reporter_id === user.user_id;
}

/** Lists carry only a photo count; the detail call carries the photos (never for Management). */
function shapeRequest(user, request, { detail = false } = {}) {
  const { images = [], resolution_proof, history = [], ...rest } = request;
  const out = { ...rest, image_count: images.length, has_proof: !!resolution_proof };
  if (detail) {
    out.history = structuredClone(history);
    if (user.role !== "Management") {
      out.images = structuredClone(images);
      if (resolution_proof) out.resolution_proof = structuredClone(resolution_proof);
    }
    if (isReporter(user.role)) {
      out.feedback_submitted = db.feedback.some((f) => f.request_id === request.request_id && f.user_id === user.user_id);
    }
  }
  return out;
}

const pushHistory = (request, status, note, actor) =>
  (request.history ||= []).push({ status, note, actor: actor.full_name, at: nowIso() });

/* ---- Demo passwords are hashed once, at start-up ----------------------------- */

const ready = (async () => {
  const demoPasswords = new Map([...demoAccounts, pendingDemoAccount].map((a) => [a.email, a.password]));
  for (const user of db.users) {
    const password = demoPasswords.get(user.email);
    if (password) await setPassword(user, password);
  }
})();

const server = (handler) => async (...args) => {
  await delay();
  await ready;
  return handler(...args);
};

/* ==========================================================================
   Public mock API (mirrors the PHP endpoints one-to-one; see docs/php-integration.md)
   ========================================================================== */
export const mock = {
  /* ---- Authentication ---------------------------------------------------- */
  login: server(async (email, password) => {
    const user = db.users.find((u) => u.email && normalizeEmail(u.email) === normalizeEmail(email));
    const valid = user?.password_hash && (await hashPassword(String(password ?? ""), user.password_salt)) === user.password_hash;
    // One generic message for "no such account" and "wrong password" so accounts cannot be probed.
    if (!valid) fail("Incorrect Gmail or password.", 401, "invalid_credentials");

    if (user.account_status === "Pending") fail("Your registration is still waiting for administrator approval. You can sign in as soon as it is approved.", 403, "account_pending");
    if (user.account_status === "Rejected") fail(`Your registration was not approved.${user.rejection_reason ? ` Reason: ${user.rejection_reason}` : ""}`, 403, "account_rejected");
    if (user.account_status === "Suspended") fail("Your account is suspended. Please contact the administrator.", 403, "account_suspended");

    sessionUserId = user.user_id;
    return publicUser(user);
  }),

  /** Re-opens a session after a page reload. `hintUserId` only exists because the mock has no cookie. */
  me: server(async (hintUserId = null) => {
    if (sessionUserId == null && hintUserId != null) {
      const hinted = findUser(hintUserId);
      if (hinted?.account_status === "Approved") sessionUserId = hinted.user_id;
    }
    return publicUser(currentUser());
  }),

  logout: server(async () => { sessionUserId = null; return null; }),

  /* ---- Users & registrations -------------------------------------------- */
  registerUser: server(async (data) => {
    const role = data.role;
    if (!isReporter(role)) fail("Choose Student or Staff as the account type.", 422);
    const first = normalizeName(data.first_name), middle = normalizeName(data.middle_name), last = normalizeName(data.last_name);
    if (![first, middle, last].every(isValidPersonName)) fail("Enter your first, middle and last name using letters only.", 422);
    const email = normalizeEmail(data.email);
    if (!isGmail(email)) fail("Use a personal Gmail address ending in @gmail.com.", 422);
    if (!isStrongPassword(data.password) || String(data.password).length > PASSWORD_RULES.max) {
      fail(`Password must be ${PASSWORD_RULES.min}–${PASSWORD_RULES.max} characters with upper/lowercase letters, a number and a symbol.`, 422);
    }
    const existing = db.users.find((u) => normalizeEmail(u.email) === email);
    if (existing) {
      const hint = existing.account_status === "Pending" ? "It is already waiting for administrator review."
        : existing.account_status === "Rejected" ? "That registration was not approved; please contact the administrator."
        : "Please sign in instead.";
      fail(`An account with this Gmail address already exists. ${hint}`, 409, "email_taken");
    }

    const isStudent = role === "Student";
    const studentId = isStudent ? normalizeStudentId(data.student_id) : undefined;
    if (isStudent) {
      if (!isValidStudentId(studentId)) fail("The student ID must be WU followed by exactly 7 digits.", 422);
      if (db.users.some((u) => u.student_id === studentId)) fail("An account with this student ID already exists.", 409, "student_id_taken");
      if (!String(data.department ?? "").trim()) fail("Department is required.", 422);
      if (!/^[1-6]$/.test(String(data.year_of_study))) fail("Choose your year of study.", 422);
    }

    const user = {
      user_id: nextId(db.users, "user_id"),
      first_name: first, middle_name: middle, last_name: last, full_name: [first, middle, last].join(" "),
      email, role, account_status: "Pending", created_at: nowIso(),
      ...(isStudent ? { student_id: studentId, department: String(data.department).trim(), year_of_study: Number(data.year_of_study) } : {}),
    };
    await setPassword(user, data.password);
    db.users.push(user);

    notifyRole("Administrator", { type: "registration_pending", message: `New registration: ${user.full_name} (${role}) is waiting for review.` });
    return publicUser(user);
  }),

  listUsers: server(async (params = {}) => {
    requireUser("Administrator");
    return db.users
      .filter((u) => (!params.status || u.account_status === params.status) && (!params.role || u.role === params.role))
      .map(publicUser);
  }),

  countPendingRegistrations: server(async () => {
    requireUser("Administrator");
    return { count: db.users.filter((u) => u.account_status === "Pending").length };
  }),

  /** decision: "approve" | "reject". Once reviewed, a registration leaves the Pending list for good. */
  reviewRegistration: server(async (id, decision, reason = "") => {
    const admin = requireUser("Administrator");
    const user = findUser(id);
    if (!user) fail("This registration no longer exists.", 404, "not_found");
    if (user.account_status !== "Pending") fail("This registration has already been reviewed.", 409, "already_reviewed");
    if (decision === "approve") {
      user.account_status = "Approved";
    } else if (decision === "reject") {
      if (!String(reason).trim()) fail("Please provide a rejection reason.", 422);
      user.account_status = "Rejected";
      user.rejection_reason = String(reason).trim().slice(0, 250);
    } else fail("Unknown decision.", 422);
    user.reviewed_by = admin.user_id;
    user.reviewed_at = nowIso();
    return publicUser(user);
  }),

  listTechnicians: server(async () => {
    requireUser("Administrator");
    return db.users.filter((u) => u.role === "Technician" && u.account_status === "Approved")
      .map((u) => ({ user_id: u.user_id, full_name: u.full_name, email: u.email }));
  }),

  createTechnician: server(async ({ full_name, email, password }) => {
    const admin = requireUser("Administrator");
    const name = normalizeName(full_name);
    if (!isValidPersonName(name)) fail("Enter the technician's full name using letters only.", 422);
    const mail = normalizeEmail(email);
    if (!isGmail(mail)) fail("Use a Gmail address ending in @gmail.com.", 422);
    if (db.users.some((u) => normalizeEmail(u.email) === mail)) fail("An account with this Gmail address already exists.", 409, "email_taken");
    if (!isStrongPassword(password) || String(password).length > PASSWORD_RULES.max) {
      fail(`Password must be ${PASSWORD_RULES.min}–${PASSWORD_RULES.max} characters with upper/lowercase letters, a number and a symbol.`, 422);
    }
    const user = {
      user_id: nextId(db.users, "user_id"), full_name: name, email: mail, role: "Technician",
      account_status: "Approved", created_by: admin.user_id, created_at: nowIso(),
    };
    await setPassword(user, password);
    db.users.push(user);
    return publicUser(user);
  }),

  resetPassword: server(async (id, password) => {
    requireUser("Administrator");
    const user = findUser(id);
    if (!user || user.role !== "Technician") fail("Technician not found.", 404, "not_found");
    if (!isStrongPassword(password) || String(password).length > PASSWORD_RULES.max) {
      fail(`Password must be ${PASSWORD_RULES.min}–${PASSWORD_RULES.max} characters with upper/lowercase letters, a number and a symbol.`, 422);
    }
    await setPassword(user, password);
    return publicUser(user);
  }),

  /** Suspend or restore an account. Admins cannot suspend themselves or other administrators. */
  setAccountStatus: server(async (id, status) => {
    const admin = requireUser("Administrator");
    const user = findUser(id);
    if (!user) fail("User not found.", 404, "not_found");
    if (user.user_id === admin.user_id || user.role === "Administrator") fail("Administrator accounts cannot be suspended.", 403, "forbidden");
    if (!["Approved", "Suspended"].includes(status) || !["Approved", "Suspended"].includes(user.account_status)) {
      fail("Only approved or suspended accounts can be changed here.", 409, "bad_state");
    }
    user.account_status = status;
    return publicUser(user);
  }),

  updateProfilePhoto: server(async (file) => {
    const user = requireUser();
    if (!isAllowedImage(file)) fail("Choose a JPG, PNG or WEBP image.", 422, "bad_file");
    if (file.size > LIMITS.maxProfilePhotoBytes) fail("Choose an image smaller than 3 MB.", 422, "bad_file");
    user.profile_picture = (await readAsDataUrl(file)).url;
    return publicUser(user);
  }),

  /* ---- Maintenance requests --------------------------------------------- */
  listRequests: server(async () => {
    const user = requireUser();
    return db.requests.filter((r) => canSee(user, r)).map((r) => shapeRequest(user, r))
      .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  }),

  getRequest: server(async (id) => {
    const user = requireUser();
    const request = findRequest(id);
    return request && canSee(user, request) ? shapeRequest(user, request, { detail: true }) : null;
  }),

  submitRequest: server(async (payload, files = []) => {
    const user = requireUser("Student", "Staff");
    const category = String(payload.category ?? "").trim();
    const location = String(payload.location ?? "").trim();
    const description = String(payload.description ?? "").trim();
    if (!category || !location || !description) fail("Category, location and description are required.", 422);
    if (description.length > LIMITS.maxDescription) fail("The description is too long.", 422);
    if (!PRIORITIES.includes(payload.priority)) fail("Choose a priority.", 422);
    if (files.length > LIMITS.maxImages) fail(`You can attach up to ${LIMITS.maxImages} images.`, 422);
    files.forEach((file) => checkImage(file, file.name));

    const images = await Promise.all(files.map(readAsDataUrl));
    const stamp = nowIso();
    const sequence = db.requests.reduce((max, r) => Math.max(max, Number(String(r.request_reference).split("-").pop()) || 0), 0) + 1;
    const request = {
      request_id: nextId(db.requests, "request_id"),
      request_reference: `WUF-${new Date().getFullYear()}-${String(sequence).padStart(4, "0")}`,
      reporter_id: user.user_id, reporter: user.full_name,
      category, location, description, priority: payload.priority,
      latitude: payload.latitude || null, longitude: payload.longitude || null,
      status: "Submitted", technician_id: null, technician: null, images,
      created_at: stamp, updated_at: stamp,
      history: [{ status: "Submitted", note: "Request submitted.", actor: user.full_name, at: stamp }],
    };
    db.requests.unshift(request);

    notifyRole("Administrator", {
      type: "request_submitted", request_id: request.request_id,
      message: `New request ${request.request_reference} (${category} · ${location}) was submitted by ${user.full_name}${images.length ? ` with ${images.length} photo${images.length > 1 ? "s" : ""}` : ""}.`,
    });
    return shapeRequest(user, request);
  }),

  /** Administrator assigns (or re-assigns) a technician and/or changes the priority. */
  assignRequest: server(async (id, { technician_id, priority }) => {
    const admin = requireUser("Administrator");
    const request = findRequest(id);
    if (!request) fail("Request not found.", 404, "not_found");
    if (FINISHED_STATUSES.includes(request.status)) fail(`A ${request.status.toLowerCase()} request cannot be reassigned.`, 409, "bad_state");
    const technician = db.users.find((u) => u.user_id === Number(technician_id) && u.role === "Technician" && u.account_status === "Approved");
    if (!technician) fail("Choose an active technician.", 422);
    if (!PRIORITIES.includes(priority)) fail("Choose a priority.", 422);

    const techChanged = request.technician_id !== technician.user_id;
    const priorityChanged = request.priority !== priority;
    if (!techChanged && !priorityChanged) fail("Nothing to save: the technician and priority are unchanged.", 409, "unchanged");

    const previousTechId = request.technician_id, previousName = request.technician, previousPriority = request.priority;
    request.technician_id = technician.user_id;
    request.technician = technician.full_name;
    request.priority = priority;
    request.updated_at = nowIso();

    if (techChanged) {
      request.status = "Assigned"; // a newly assigned technician has not started yet
      pushHistory(request, "Assigned", previousName ? `Reassigned from ${previousName} to ${technician.full_name}.` : `Assigned to ${technician.full_name}.`, admin);
      notify(technician.user_id, {
        type: "request_assigned", request_id: request.request_id,
        message: `You have been assigned request ${request.request_reference}: ${request.category} at ${request.location} (${priority} priority).`,
      });
      notify(previousTechId, { type: "request_unassigned", message: `Request ${request.request_reference} was reassigned to another technician.` });
      notify(request.reporter_id, {
        type: "status_changed", request_id: request.request_id,
        message: `Your request ${request.request_reference} has been assigned to ${technician.full_name}.`,
      });
    } else {
      pushHistory(request, request.status, `Priority changed from ${previousPriority} to ${priority}.`, admin);
      notify(technician.user_id, {
        type: "request_updated", request_id: request.request_id,
        message: `The priority of ${request.request_reference} was changed to ${priority}.`,
      });
    }
    return shapeRequest(admin, request);
  }),

  /** Assigned technician reports progress or completion (completion needs notes and a photo). */
  updateRequestResolution: server(async (id, data, proofFile = null) => {
    const tech = requireUser("Technician");
    const request = findRequest(id);
    if (!request || request.technician_id !== tech.user_id) fail("Request not found.", 404, "not_found");
    if (FINISHED_STATUSES.includes(request.status)) fail(`This request is already ${request.status.toLowerCase()}.`, 409, "bad_state");
    if (!["In Progress", "Resolved"].includes(data.status)) fail("Choose In Progress or Resolved.", 422);
    const notes = String(data.resolution_notes ?? "").trim();
    if (data.status === "Resolved") {
      if (!notes) fail("Resolution notes are required before resolving.", 422);
      if (!proofFile) fail("Please attach a photo of the completed work before resolving.", 422);
    }
    if (proofFile) checkImage(proofFile, "Completion photo");

    const previousStatus = request.status;
    request.status = data.status;
    if (notes) request.resolution_notes = notes;
    if (proofFile) request.resolution_proof = await readAsDataUrl(proofFile);
    request.updated_at = nowIso();
    pushHistory(request, data.status, notes || (data.status === "In Progress" ? "Technician started work." : "Work completed."), tech);

    if (data.status !== previousStatus) {
      if (data.status === "Resolved") {
        notify(request.reporter_id, {
          type: "request_resolved", request_id: request.request_id,
          message: `Your request ${request.request_reference} has been resolved. Open it to see the completion photo and leave feedback.`,
        });
        notifyRole("Administrator", {
          type: "request_resolved", request_id: request.request_id,
          message: `${tech.full_name} marked ${request.request_reference} as Resolved. Review it and close the request.`,
        });
      } else {
        notify(request.reporter_id, {
          type: "status_changed", request_id: request.request_id,
          message: `Work has started on your request ${request.request_reference}. Status: In Progress.`,
        });
      }
    }
    return shapeRequest(tech, request);
  }),

  closeRequest: server(async (id) => {
    const admin = requireUser("Administrator");
    const request = findRequest(id);
    if (!request) fail("Request not found.", 404, "not_found");
    if (["Closed", "Rejected"].includes(request.status)) fail(`This request is already ${request.status.toLowerCase()}.`, 409, "bad_state");
    request.status = "Closed";
    request.updated_at = nowIso();
    pushHistory(request, "Closed", "Request closed by the administrator.", admin);
    notify(request.reporter_id, {
      type: "request_closed", request_id: request.request_id,
      message: `Your request ${request.request_reference} has been closed. Thank you for reporting it.`,
    });
    return shapeRequest(admin, request);
  }),

  addFeedback: server(async ({ request_id, rating, comment }) => {
    const user = requireUser("Student", "Staff");
    const request = findRequest(request_id);
    if (!request || request.reporter_id !== user.user_id) fail("Request not found.", 404, "not_found");
    if (!["Resolved", "Closed"].includes(request.status)) fail("Feedback opens once the work is resolved.", 409, "bad_state");
    if (db.feedback.some((f) => f.request_id === request.request_id && f.user_id === user.user_id)) fail("You have already sent feedback for this request.", 409, "duplicate");
    const score = Number(rating);
    if (!(score >= 1 && score <= 5)) fail("Choose a rating from 1 to 5.", 422);
    db.feedback.push({ request_id: request.request_id, user_id: user.user_id, rating: score, comment: String(comment ?? "").trim().slice(0, 500), submitted_at: nowIso() });
    return { ok: true };
  }),

  /* ---- Notifications: always the signed-in user's own -------------------- */
  listNotifications: server(async () => {
    const user = requireUser();
    return structuredClone(
      db.notifications.filter((n) => n.recipient_id === user.user_id)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.notification_id - a.notification_id),
    );
  }),

  markNotificationRead: server(async (id) => {
    const user = requireUser();
    const note = db.notifications.find((n) => n.notification_id === Number(id) && n.recipient_id === user.user_id);
    if (!note) fail("Notification not found.", 404, "not_found");
    note.is_read = true;
    return structuredClone(note);
  }),

  markAllNotificationsRead: server(async () => {
    const user = requireUser();
    db.notifications.filter((n) => n.recipient_id === user.user_id).forEach((n) => { n.is_read = true; });
    return { ok: true };
  }),

  /* ---- Drafts, directory, reference data -------------------------------- */
  getDraft: server(async () => {
    const user = requireUser("Student", "Staff");
    return structuredClone(db.drafts.find((d) => d.user_id === user.user_id) || null);
  }),
  saveDraft: server(async (data) => {
    const user = requireUser("Student", "Staff");
    const draft = { ...data, user_id: user.user_id, saved_at: nowIso() };
    db.drafts = db.drafts.filter((d) => d.user_id !== user.user_id);
    db.drafts.push(draft);
    return structuredClone(draft);
  }),
  deleteDraft: server(async () => {
    const user = requireUser("Student", "Staff");
    db.drafts = db.drafts.filter((d) => d.user_id !== user.user_id);
    return null;
  }),

  importDirectory: server(async (rows) => {
    requireUser("Administrator");
    db.directory.push(...rows);
    return { imported: rows.length };
  }),

  getReferenceData: server(async () => ({
    departments: [...db.departments], categories: [...db.categories], locations: [...db.locations],
  })),
};
