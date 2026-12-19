import { Router } from "express";
import mongoose from "mongoose";
import { ACCOUNT_STATUSES, FINISHED_STATUSES, LIMITS, OFFICER_ROLE, REPORTER_ROLES, ROLES } from "../config/constants.js";
import { requireUser } from "../middleware/auth.js";
import { registerLimiter } from "../middleware/rateLimits.js";
import { profilePhoto } from "../middleware/upload.js";
import { Draft, Notification, Request, User } from "../models/index.js";
import { toPublicUser } from "../models/User.js";
import { removeStored, saveImage } from "../services/files.js";
import { hashPassword } from "../services/passwords.js";
import { notifyRole } from "../services/notify.js";
import { endSessionsOf } from "../services/sessions.js";
import { parseStudentFields } from "../services/studentInput.js";
import { fail } from "../utils/ApiError.js";
import { idParam, nextSeq } from "../utils/ids.js";
import { sendStoredImage } from "../utils/sendStored.js";
import {
  PASSWORD_MESSAGE, isGmail, isStrongPassword, isValidPersonName, isValidStudentId,
  normalizeEmail, normalizeName, normalizeStudentId, text,
} from "../utils/validators.js";

const router = Router();

/** Maps a duplicate-key error from MongoDB to the friendly messages the UI knows. */
function rethrowDuplicate(error) {
  if (error?.code !== 11000) throw error;
  if (error.keyPattern?.student_id) fail("An account with this student ID already exists.", 409, "student_id_taken");
  fail("An account with this Gmail address already exists.", 409, "email_taken");
}

/** POST /api/users/register — public self-registration (students only); the account stays Pending. */
router.post("/register", registerLimiter(), async (req, res) => {
  const data = req.body ?? {};
  const role = typeof data.role === "string" && data.role ? data.role : "Student";
  if (!REPORTER_ROLES.includes(role)) fail("Only students can register for now.", 422);

  const first = normalizeName(text(data.first_name, 100)), middle = normalizeName(text(data.middle_name, 100)), last = normalizeName(text(data.last_name, 100));
  if (![first, middle, last].every(isValidPersonName)) fail("Enter your first, middle and last name using letters only.", 422);

  const email = normalizeEmail(text(data.email, 200));
  if (!isGmail(email)) fail("Use a personal Gmail address ending in @gmail.com.", 422);
  if (!isStrongPassword(data.password)) fail(PASSWORD_MESSAGE, 422);

  const existing = await User.findOne({ email }).select("account_status");
  if (existing) {
    const hint = existing.account_status === "Pending" ? "It is already waiting for administrator review."
      : existing.account_status === "Rejected" ? "That registration was not approved; please contact the administrator."
      : "Please sign in instead.";
    fail(`An account with this Gmail address already exists. ${hint}`, 409, "email_taken");
  }

  const isStudent = role === "Student";
  let student = {};
  if (isStudent) {
    const studentId = normalizeStudentId(data.student_id);
    if (!isValidStudentId(studentId)) fail("The student ID must be WU followed by exactly 7 digits.", 422);
    if (await User.exists({ student_id: studentId })) fail("An account with this student ID already exists.", 409, "student_id_taken");
    const department = text(data.department, 100);
    if (!department) fail("Department is required.", 422);
    if (!/^[1-6]$/.test(String(data.year_of_study))) fail("Choose your year of study.", 422);
    student = { student_id: studentId, department, year_of_study: Number(data.year_of_study) };
  }

  let user;
  try {
    user = await User.create({
      user_id: await nextSeq("user"),
      first_name: first, middle_name: middle, last_name: last, full_name: [first, middle, last].join(" "),
      email, role, account_status: "Pending", password_hash: await hashPassword(data.password), ...student,
    });
  } catch (error) {
    rethrowDuplicate(error);
  }

  await notifyRole("Administrator", { type: "registration_pending", message: `New registration: ${user.full_name} (${role}) is waiting for review.` });
  res.status(201).json(user.toPublic());
});

/**
 * GET /api/users — administrator only.
 *   ?status=&role=                 → [user]
 *   ?status=Pending&count=1        → { count }
 *   ?role=Technician&status=Approved&fields=basic → [{ user_id, full_name, email }]
 */
router.get("/", requireUser("Administrator", OFFICER_ROLE), async (req, res) => {
  const { status, role, count, fields } = req.query;
  // The Student Services Officer only needs the list of active technicians (to assign requests); everything else is for the Administrator.
  if (req.user.role === OFFICER_ROLE && !(role === "Technician" && fields === "basic")) fail("You do not have permission to do that.", 403, "forbidden");
  const filter = {};
  if (status !== undefined) {
    if (typeof status !== "string" || !ACCOUNT_STATUSES.includes(status)) fail("Unknown account status.", 422);
    filter.account_status = status;
  }
  if (role !== undefined) {
    if (typeof role !== "string" || !ROLES.includes(role)) fail("Unknown role.", 422);
    filter.role = role;
  }
  if (count !== undefined) return res.json({ count: await User.countDocuments(filter) });

  // lean(): plain objects straight from MongoDB (no document hydration) — much faster for lists of thousands of students.
  const users = await User.find(filter).select("-password_hash").sort({ user_id: 1 }).lean();
  if (fields === "basic") return res.json(users.map((u) => ({ user_id: u.user_id, full_name: u.full_name, email: u.email })));
  // How much unfinished work each person still has (the Administrator no longer reads open requests, only completed ones).
  const open = await Request.aggregate([
    { $match: { status: { $nin: FINISHED_STATUSES } } },
    { $facet: { jobs: [{ $match: { technician_id: { $ne: null } } }, { $group: { _id: "$technician_id", n: { $sum: 1 } } }], filed: [{ $group: { _id: "$reporter_id", n: { $sum: 1 } } }] } },
  ]);
  const jobs = new Map((open[0]?.jobs ?? []).map((x) => [x._id, x.n]));
  const filed = new Map((open[0]?.filed ?? []).map((x) => [x._id, x.n]));
  res.json(users.map((u) => ({ ...toPublicUser(u), open_jobs: jobs.get(u.user_id) ?? 0, open_filed: filed.get(u.user_id) ?? 0 })));
});

/** PUT /api/users/:id/review  { decision: "approve" | "reject", reason? } */
router.put("/:id/review", requireUser("Administrator"), async (req, res) => {
  const admin = req.user;
  const id = idParam(req.params.id, "This registration no longer exists.");
  const decision = req.body?.decision;
  if (decision !== "approve" && decision !== "reject") fail("Unknown decision.", 422);

  const set = { reviewed_by: admin.user_id, reviewed_at: new Date() };
  if (decision === "approve") {
    set.account_status = "Approved";
  } else {
    const reason = text(req.body?.reason, 250);
    if (!reason) fail("Please provide a rejection reason.", 422);
    set.account_status = "Rejected";
    set.rejection_reason = reason;
  }
  // Atomic: only a Pending account can be reviewed, and only once (even if two administrators click at the same time).
  const user = await User.findOneAndUpdate({ user_id: id, account_status: "Pending" }, { $set: set }, { new: true });
  if (!user) {
    const exists = await User.exists({ user_id: id });
    if (exists) fail("This registration has already been reviewed.", 409, "already_reviewed");
    fail("This registration no longer exists.", 404, "not_found");
  }
  res.json(user.toPublic());
});

/** POST /api/users/technicians  { full_name, email, password } — only administrators create technicians. */
router.post("/technicians", requireUser("Administrator"), async (req, res) => {
  const name = normalizeName(text(req.body?.full_name, 100));
  if (!isValidPersonName(name)) fail("Enter the technician's full name using letters only.", 422);
  const email = normalizeEmail(text(req.body?.email, 200));
  if (!isGmail(email)) fail("Use a Gmail address ending in @gmail.com.", 422);
  if (await User.exists({ email })) fail("An account with this Gmail address already exists.", 409, "email_taken");
  if (!isStrongPassword(req.body?.password)) fail(PASSWORD_MESSAGE, 422);

  let user;
  try {
    user = await User.create({
      user_id: await nextSeq("user"), full_name: name, email, role: "Technician", account_status: "Approved",
      password_hash: await hashPassword(req.body.password), must_change_password: true, created_by: req.user.user_id,
    });
  } catch (error) {
    rethrowDuplicate(error);
  }
  res.status(201).json(user.toPublic());
});

/** POST /api/users/officer  { full_name, email, password } — the Administrator creates THE Student Services Officer account (only one can exist). */
router.post("/officer", requireUser("Administrator"), async (req, res) => {
  const name = normalizeName(text(req.body?.full_name, 100));
  if (!isValidPersonName(name)) fail("Enter the officer's full name using letters only.", 422);
  const email = normalizeEmail(text(req.body?.email, 200));
  if (!isGmail(email)) fail("Use a Gmail address ending in @gmail.com.", 422);
  if (!isStrongPassword(req.body?.password)) fail(PASSWORD_MESSAGE, 422);
  if (await User.exists({ role: OFFICER_ROLE })) fail("A Student Services Officer account already exists. Reset its password, or delete it first to create another.", 409, "officer_exists");
  if (await User.exists({ email })) fail("An account with this Gmail address already exists.", 409, "email_taken");

  let user;
  try {
    user = await User.create({
      user_id: await nextSeq("user"), full_name: name, email, role: OFFICER_ROLE, account_status: "Approved",
      password_hash: await hashPassword(req.body.password), must_change_password: true, created_by: req.user.user_id,
    });
  } catch (error) {
    if (error?.code === 11000 && error.keyPattern?.role) fail("A Student Services Officer account already exists.", 409, "officer_exists");
    rethrowDuplicate(error);
  }
  res.status(201).json(user.toPublic());
});

/** POST /api/users/students  { first_name, middle_name, last_name, email, student_id, department, year_of_study, password } — administrator adds one student. */
router.post("/students", requireUser("Administrator"), async (req, res) => {
  const fields = parseStudentFields(req.body);
  if (!isStrongPassword(req.body?.password)) fail(PASSWORD_MESSAGE, 422);
  if (await User.exists({ email: fields.email })) fail("An account with this Gmail address already exists.", 409, "email_taken");
  if (await User.exists({ student_id: fields.student_id })) fail("An account with this student ID already exists.", 409, "student_id_taken");

  let user;
  try {
    user = await User.create({
      user_id: await nextSeq("user"), ...fields, role: "Student", account_status: "Approved", // same result as a registration the administrator approved
      password_hash: await hashPassword(req.body.password), must_change_password: true, created_by: req.user.user_id, reviewed_by: req.user.user_id, reviewed_at: new Date(),
    });
  } catch (error) {
    rethrowDuplicate(error);
  }
  res.status(201).json(user.toPublic());
});

/** POST /api/users/photo — own profile picture (multipart field "photo"). */
router.post("/photo", requireUser(), profilePhoto, async (req, res) => {
  if (!req.file) fail("Choose a JPG, PNG or WEBP image.", 422, "bad_file");
  const saved = await saveImage(req.file, { label: "Profile photo", maxBytes: LIMITS.maxProfilePhotoBytes });
  const previous = req.user.profile_photo?.file;
  req.user.profile_photo = { file: saved.file, type: saved.type, size: saved.size, updated_at: new Date() };
  await req.user.save();
  await removeStored(previous);
  res.json(req.user.toPublic());
});

/** GET /api/users/:id/photo — the owner or an administrator. */
router.get("/:id/photo", requireUser(), async (req, res) => {
  const id = idParam(req.params.id, "Photo not found.");
  if (req.user.user_id !== id && req.user.role !== "Administrator") fail("Photo not found.", 404, "not_found");
  const user = await User.findOne({ user_id: id }).select("profile_photo");
  if (!user?.profile_photo?.file) fail("Photo not found.", 404, "not_found");
  await sendStoredImage(res, user.profile_photo.file);
});

/** PUT /api/users/:id/password  { password } — administrator resets a technician's, student's or officer's password. */
router.put("/:id/password", requireUser("Administrator"), async (req, res) => {
  const id = idParam(req.params.id, "Account not found.");
  const user = await User.findOne({ user_id: id });
  if (!user || !["Technician", "Student", OFFICER_ROLE].includes(user.role)) fail("Account not found.", 404, "not_found");
  if (!isStrongPassword(req.body?.password)) fail(PASSWORD_MESSAGE, 422);
  user.password_hash = await hashPassword(req.body.password);
  user.must_change_password = true; // the administrator knows this password, so the person must replace it at the next sign-in
  await user.save();
  await endSessionsOf(user.user_id); // the old password may be compromised: sign them out everywhere
  res.json(user.toPublic());
});

/** PUT /api/users/:id/status  { account_status: "Approved" | "Suspended" } */
router.put("/:id/status", requireUser("Administrator"), async (req, res) => {
  const id = idParam(req.params.id, "User not found.");
  const user = await User.findOne({ user_id: id });
  if (!user) fail("User not found.", 404, "not_found");
  if (user.user_id === req.user.user_id || user.role === "Administrator") fail("Administrator accounts cannot be suspended.", 403, "forbidden");
  const status = req.body?.account_status;
  const allowed = ["Approved", "Suspended"];
  if (!allowed.includes(status) || !allowed.includes(user.account_status)) fail("Only approved or suspended accounts can be changed here.", 409, "bad_state");
  user.account_status = status;
  await user.save();
  if (status === "Suspended") await endSessionsOf(user.user_id); // suspension takes effect immediately
  res.json(user.toPublic());
});

/**
 * DELETE /api/users/:id — administrator deletes a STUDENT, TECHNICIAN or OFFICER account (204).
 * Their requests stay in the records (with the name they were filed under). The person's sign-ins, draft, notifications and
 * profile picture are removed. A technician who still has unfinished work cannot be deleted until it is reassigned.
 */
router.delete("/:id", requireUser("Administrator"), async (req, res) => {
  const id = idParam(req.params.id, "Account not found.");
  const user = await User.findOne({ user_id: id });
  if (!user || !["Student", "Technician", OFFICER_ROLE].includes(user.role)) fail("Account not found.", 404, "not_found");

  if (user.role === "Technician") {
    const open = await Request.countDocuments({ technician_id: id, status: mongoose.trusted({ $nin: FINISHED_STATUSES }) });
    if (open) fail(`${user.full_name} still has ${open} unfinished request${open > 1 ? "s" : ""}. Reassign them before deleting this technician.`, 409, "has_active_work");
  }

  await User.deleteOne({ user_id: id });
  await endSessionsOf(id);
  await Promise.all([Draft.deleteOne({ user_id: id }), Notification.deleteMany({ recipient_id: id }), removeStored(user.profile_photo?.file)]);
  res.status(204).end();
});

export default router;
