import { Router } from "express";
import mongoose from "mongoose";
import { COMPLETED_STATUSES, FINISHED_STATUSES, LIMITS, OFFICER_ROLE, PRIORITIES } from "../config/constants.js";
import { requireUser } from "../middleware/auth.js";
import { proofPhoto, requestPhotos } from "../middleware/upload.js";
import { Request, User } from "../models/index.js";
import { removeStored, saveImage, saveVideo } from "../services/files.js";
import { purgeRequestPhotosIfDone } from "../services/photos.js";
import { notify, notifyReporters, notifyRole } from "../services/notify.js";
import { canSee, canSeePhotos, shapeRequest } from "../services/requestShape.js";
import { fail } from "../utils/ApiError.js";
import { idParam, nextSeq } from "../utils/ids.js";
import { sendStoredImage } from "../utils/sendStored.js";
import { isStoredName } from "../services/files.js";
import { text } from "../utils/validators.js";

const router = Router();
const notFound = () => fail("Request not found.", 404, "not_found");
const conflict = () => fail("This request was just changed by someone else. Reload it and try again.", 409, "conflict");

/** Loads a request the caller is allowed to see, or answers 404 (never reveals that it exists). */
async function visibleRequest(req) {
  const request = await Request.findOne({ request_id: idParam(req.params.id, "Request not found.") }).lean();
  if (!request || !canSee(req.user, request)) notFound();
  return request;
}

/** Open (unfinished) reports for the same category and place: the same problem may already have been reported by another student. */
const similarOpen = (category, location, extra = {}) =>
  Request.find({ category, location, status: mongoose.trusted({ $nin: FINISHED_STATUSES }), ...extra }).sort({ created_at: 1 }).limit(8).lean();

const historyEntry = (status, note, actor) => ({ status, note, actor: actor.full_name, at: new Date() });

/** Coordinates are optional; when present they must be real numbers on Earth. */
function parseCoordinates(body) {
  const read = (value, limit, label) => {
    const raw = text(value, 40);
    if (!raw) return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || Math.abs(n) > limit) fail(`The ${label} is not valid.`, 422);
    return n;
  };
  const latitude = read(body.latitude, 90, "latitude");
  const longitude = read(body.longitude, 180, "longitude");
  return latitude !== null && longitude !== null ? { latitude, longitude } : { latitude: null, longitude: null };
}

/** GET /api/requests — only what the caller may see (student: own or supported · technician: assigned · officer/management: all · administrator: completed only). */
router.get("/", requireUser(), async (req, res) => {
  const { role, user_id } = req.user;
  const filter = role === "Technician" ? { technician_id: user_id }
    : role === OFFICER_ROLE || role === "Management" ? {}
    : role === "Administrator" ? { status: mongoose.trusted({ $in: COMPLETED_STATUSES }) }
    : { $or: [{ reporter_id: user_id }, { "supporters.user_id": user_id }] };
  const requests = await Request.find(filter).select("-history").sort({ updated_at: -1, request_id: -1 }).lean();
  res.json(await Promise.all(requests.map((r) => shapeRequest(req.user, r))));
});

/** GET /api/requests/similar?category=&location= — (students) open reports of the same problem at the same place, so they can follow one instead of filing a copy. */
router.get("/similar", requireUser("Student"), async (req, res) => {
  const category = text(req.query.category, 100), location = text(req.query.location, 200);
  if (!category || !location) return res.json([]);
  const me = req.user.user_id;
  const found = await similarOpen(category, location);
  res.json(found.map((r) => ({
    request_id: r.request_id, request_reference: r.request_reference, status: r.status, created_at: r.created_at,
    description: r.description.length > 160 ? `${r.description.slice(0, 157)}…` : r.description,
    supporters_count: (r.supporters ?? []).length,
    mine: r.reporter_id === me || (r.supporters ?? []).some((s) => s.user_id === me),
  })));
});

/** GET /api/requests/:id — full detail (photos and completion proof never go to Management). */
router.get("/:id", requireUser(), async (req, res) => {
  res.json(await shapeRequest(req.user, await visibleRequest(req), { detail: true }));
});

/** GET /api/requests/:id/files/:file — a photo, with the SAME visibility rule as the request itself. */
router.get("/:id/files/:file", requireUser(), async (req, res) => {
  const request = await visibleRequest(req);
  if (!canSeePhotos(req.user) || !isStoredName(req.params.file)) notFound();
  const stored = [...(request.images ?? []), request.resolution_proof, request.video, request.resolution_video].find((f) => f?.file === req.params.file);
  if (!stored) notFound();
  await sendStoredImage(res, stored.file, req);
});

/** POST /api/requests (multipart: category, location, priority, description, latitude?, longitude?, images[]) */
router.post("/", requireUser("Student"), requestPhotos, async (req, res) => {
  const user = req.user;
  const body = req.body ?? {};
  const category = text(body.category, 100);
  const location = text(body.location, 200);
  const description = typeof body.description === "string" ? body.description.trim() : "";
  if (!category || !location || !description) fail("Category, location and description are required.", 422);
  if (description.length > LIMITS.maxDescription) fail("The description is too long.", 422);
  if (!PRIORITIES.includes(body.priority)) fail("Choose a priority.", 422);
  const coordinates = parseCoordinates(body);
  const files = req.files?.images ?? [];
  const videoFile = req.files?.video?.[0];

  const images = [];
  let video = null;
  try {
    for (const file of files) images.push(await saveImage(file, { label: file.originalname || "Image", maxBytes: LIMITS.maxImageBytes }));
    if (videoFile) video = await saveVideo(videoFile, { label: "Video", maxBytes: LIMITS.maxVideoBytes });

    const year = new Date().getFullYear();
    const sequence = await nextSeq(`request-ref-${year}`);
    const request = await Request.create({
      request_id: await nextSeq("request"),
      request_reference: `WUF-${year}-${String(sequence).padStart(4, "0")}`,
      reporter_id: user.user_id, reporter: user.full_name,
      category, location, description, priority: body.priority, ...coordinates,
      status: "Submitted", images, ...(video ? { video } : {}),
      history: [historyEntry("Submitted", "Request submitted.", user)],
    });

    await notifyRole(OFFICER_ROLE, {
      type: "request_submitted", request_id: request.request_id,
      message: `New request ${request.request_reference} (${category} · ${location}) was submitted by ${user.full_name}${images.length ? ` with ${images.length} photo${images.length > 1 ? "s" : ""}` : ""}${video ? " and a video" : ""}.`,
    });
    res.status(201).json(await shapeRequest(user, request.toObject()));
  } catch (error) {
    await removeStored(...images.map((i) => i.file), video?.file); // nothing is kept for a request that was not saved
    throw error;
  }
});

/** PUT /api/requests/:id/assign  { technician_id, priority } — the Student Services Officer assigns / re-assigns / changes priority. */
router.put("/:id/assign", requireUser(OFFICER_ROLE), async (req, res) => {
  const admin = req.user;
  const id = idParam(req.params.id, "Request not found.");
  const request = await Request.findOne({ request_id: id }).lean();
  if (!request) notFound();
  if (FINISHED_STATUSES.includes(request.status)) fail(`A ${request.status.toLowerCase()} request cannot be reassigned.`, 409, "bad_state");

  const technician = await User.findOne({ user_id: Number(req.body?.technician_id) || -1, role: "Technician", account_status: "Approved" });
  if (!technician) fail("Choose an active technician.", 422);
  const priority = req.body?.priority;
  if (!PRIORITIES.includes(priority)) fail("Choose a priority.", 422);

  const techChanged = request.technician_id !== technician.user_id;
  const priorityChanged = request.priority !== priority;
  if (!techChanged && !priorityChanged) fail("Nothing to save: the technician and priority are unchanged.", 409, "unchanged");

  const set = { technician_id: technician.user_id, technician: technician.full_name, priority };
  let entry;
  if (techChanged) {
    set.status = "Assigned"; // a newly assigned technician has not started yet
    entry = historyEntry("Assigned", request.technician ? `Reassigned from ${request.technician} to ${technician.full_name}.` : `Assigned to ${technician.full_name}.`, admin);
  } else {
    entry = historyEntry(request.status, `Priority changed from ${request.priority} to ${priority}.`, admin);
  }
  const updated = await Request.findOneAndUpdate(
    { request_id: id, status: request.status, technician_id: request.technician_id ?? null },
    { $set: set, $push: { history: entry } },
    { new: true },
  ).lean();
  if (!updated) conflict();

  if (techChanged) {
    await notify(technician.user_id, {
      type: "request_assigned", request_id: id,
      message: `You have been assigned request ${updated.request_reference}: ${updated.category} at ${updated.location} (${priority} priority).`,
    });
    if (request.technician_id) {
      await notify(request.technician_id, { type: "request_unassigned", message: `Request ${updated.request_reference} was reassigned to another technician.` });
    }
    await notifyReporters(updated, {
      type: "status_changed", request_id: id, message: `Your request ${updated.request_reference} has been assigned to ${technician.full_name}.`,
    });
  } else {
    await notify(technician.user_id, { type: "request_updated", request_id: id, message: `The priority of ${updated.request_reference} was changed to ${priority}.` });
  }
  res.json(await shapeRequest(admin, updated));
});

/** POST /api/requests/:id/resolution (multipart: status, resolution_notes, resolution_proof and/or resolution_video) — the ASSIGNED technician only. */
router.post("/:id/resolution", requireUser("Technician"), proofPhoto, async (req, res) => {
  const tech = req.user;
  const id = idParam(req.params.id, "Request not found.");
  const request = await Request.findOne({ request_id: id }).lean();
  if (!request || request.technician_id !== tech.user_id) notFound();
  if (FINISHED_STATUSES.includes(request.status)) fail(`This request is already ${request.status.toLowerCase()}.`, 409, "bad_state");

  const photoFile = req.files?.resolution_proof?.[0];
  const videoFile = req.files?.resolution_video?.[0];
  const status = req.body?.status;
  if (status !== "In Progress" && status !== "Resolved") fail("Choose In Progress or Resolved.", 422);
  const notes = typeof req.body?.resolution_notes === "string" ? req.body.resolution_notes.trim() : "";
  if (notes.length > LIMITS.maxResolutionNotes) fail("The notes are too long.", 422);
  if (status === "Resolved") {
    if (!notes) fail("Resolution notes are required before resolving.", 422);
    if (!photoFile && !videoFile && !request.resolution_proof?.file && !request.resolution_video?.file) {
      fail("Please attach a photo or a short video of the completed work before resolving.", 422);
    }
  }

  const proof = photoFile ? await saveImage(photoFile, { label: "Completion photo", maxBytes: LIMITS.maxImageBytes }) : null;
  let proofVideo = null;
  try {
    proofVideo = videoFile ? await saveVideo(videoFile, { label: "Completion video", maxBytes: LIMITS.maxVideoBytes }) : null;
  } catch (error) {
    await removeStored(proof?.file);
    throw error;
  }
  const set = { status };
  if (notes) set.resolution_notes = notes;
  if (proof) set.resolution_proof = proof;
  if (proofVideo) set.resolution_video = proofVideo;
  const note = notes || (status === "In Progress" ? "Technician started work." : "Work completed.");

  const updated = await Request.findOneAndUpdate(
    { request_id: id, technician_id: tech.user_id, status: request.status },
    { $set: set, $push: { history: historyEntry(status, note, tech) } },
    { new: true },
  ).lean();
  if (!updated) {
    await removeStored(proof?.file, proofVideo?.file);
    conflict();
  }
  if (proof) await removeStored(request.resolution_proof?.file); // the replaced completion photo
  if (proofVideo) await removeStored(request.resolution_video?.file); // the replaced completion video

  if (status !== request.status) {
    if (status === "Resolved") {
      await notifyReporters(updated, {
        type: "request_resolved", request_id: id,
        message: `Your request ${updated.request_reference} has been resolved. Open it to see the proof of the completed work and leave feedback.`,
      });
      await notifyRole(OFFICER_ROLE, {
        type: "request_resolved", request_id: id, message: `${tech.full_name} marked ${updated.request_reference} as Resolved. Review it and close the request.`,
      });
    } else {
      await notifyReporters(updated, {
        type: "status_changed", request_id: id, message: `Work has started on your request ${updated.request_reference}. Status: In Progress.`,
      });
    }
  }
  res.json(await shapeRequest(tech, updated));
});

/** PUT /api/requests/:id/close — the Student Services Officer closes a request; the reporter is notified. */
router.put("/:id/close", requireUser(OFFICER_ROLE), async (req, res) => {
  const id = idParam(req.params.id, "Request not found.");
  const request = await Request.findOne({ request_id: id }).lean();
  if (!request) notFound();
  if (["Closed", "Rejected"].includes(request.status)) fail(`This request is already ${request.status.toLowerCase()}.`, 409, "bad_state");

  const updated = await Request.findOneAndUpdate(
    { request_id: id, status: request.status },
    { $set: { status: "Closed" }, $push: { history: historyEntry("Closed", "Request closed by the Student Services Officer.", req.user) } },
    { new: true },
  ).lean();
  if (!updated) conflict();

  await notifyReporters(updated, {
    type: "request_closed", request_id: id, message: `Your request ${updated.request_reference} has been closed. Thank you for reporting it.`,
  });
  // Verified and closed: if the reporter already sent feedback, the pictures are no longer needed.
  const purged = await purgeRequestPhotosIfDone(id);
  res.json(await shapeRequest(req.user, purged ? await Request.findOne({ request_id: id }).lean() : updated));
});

/**
 * POST /api/requests/:id/escalate  { reason } — the ASSIGNED technician reports that the problem is beyond what they can fix.
 * The request goes to "Under Review"; the Student Services Officer and the student(s) are told at once, and the officer reassigns or rejects it.
 */
router.post("/:id/escalate", requireUser("Technician"), async (req, res) => {
  const tech = req.user;
  const id = idParam(req.params.id, "Request not found.");
  const request = await Request.findOne({ request_id: id }).lean();
  if (!request || request.technician_id !== tech.user_id) notFound();
  if (FINISHED_STATUSES.includes(request.status) || request.status === "Under Review") fail(`This request is already ${request.status.toLowerCase()}.`, 409, "bad_state");
  const reason = text(req.body?.reason, 500);
  if (reason.length < 5) fail("Please explain what is wrong, so the officer can decide what to do.", 422);

  const updated = await Request.findOneAndUpdate(
    { request_id: id, technician_id: tech.user_id, status: request.status },
    { $set: { status: "Under Review" }, $push: { history: historyEntry("Under Review", `Escalated by the technician: ${reason}`, tech) } },
    { new: true },
  ).lean();
  if (!updated) conflict();

  await notifyRole(OFFICER_ROLE, {
    type: "request_escalated", request_id: id,
    message: `${tech.full_name} cannot complete ${updated.request_reference} (${updated.category} · ${updated.location}). Reason: ${reason} Please reassign or reject it.`,
  });
  await notifyReporters(updated, {
    type: "request_escalated", request_id: id,
    message: `Your request ${updated.request_reference} needs a closer look: the technician reported a problem and the Student Services Officer has been informed.`,
  });
  res.json(await shapeRequest(tech, updated));
});

/** PUT /api/requests/:id/reject  { reason } — the officer rejects a request that cannot be handled (the student is told why). */
router.put("/:id/reject", requireUser(OFFICER_ROLE), async (req, res) => {
  const id = idParam(req.params.id, "Request not found.");
  const request = await Request.findOne({ request_id: id }).lean();
  if (!request) notFound();
  if (FINISHED_STATUSES.includes(request.status)) fail(`This request is already ${request.status.toLowerCase()}.`, 409, "bad_state");
  const reason = text(req.body?.reason, 500);
  if (!reason) fail("Please give the student a reason.", 422);

  const updated = await Request.findOneAndUpdate(
    { request_id: id, status: request.status },
    { $set: { status: "Rejected", images: [], photos_removed_at: new Date() }, $unset: { video: 1, resolution_proof: 1, resolution_video: 1 }, $push: { history: historyEntry("Rejected", `Rejected: ${reason}`, req.user) } },
    { new: true },
  ).lean();
  if (!updated) conflict();
  await removeStored(...[...(request.images ?? []), request.video, request.resolution_proof, request.resolution_video].filter(Boolean).map((f) => f.file)); // rejected: no feedback will ever come
  await notifyReporters(updated, { type: "request_rejected", request_id: id, message: `Your request ${updated.request_reference} was not accepted. Reason: ${reason}` });
  if (request.technician_id) await notify(request.technician_id, { type: "request_unassigned", message: `Request ${updated.request_reference} was rejected by the officer.` });
  res.json(await shapeRequest(req.user, updated));
});

/** POST /api/requests/:id/support — a student who has the SAME problem at the SAME place follows the existing report instead of filing a copy. */
router.post("/:id/support", requireUser("Student"), async (req, res) => {
  const user = req.user;
  const id = idParam(req.params.id, "Request not found.");
  const updated = await Request.findOneAndUpdate(
    { request_id: id, status: mongoose.trusted({ $nin: FINISHED_STATUSES }), reporter_id: mongoose.trusted({ $ne: user.user_id }), "supporters.user_id": mongoose.trusted({ $ne: user.user_id }) },
    { $push: { supporters: { user_id: user.user_id, name: user.full_name, at: new Date() }, history: { status: "Submitted", note: `${user.full_name} also reported this problem.`, actor: user.full_name, at: new Date() } } },
    { new: true },
  ).lean();
  if (!updated) fail("This report is already finished, or you already follow it.", 409, "bad_state");
  await notifyRole(OFFICER_ROLE, { type: "request_supported", request_id: id, message: `Another student confirmed the same problem in ${updated.request_reference} (${updated.supporters.length + 1} students now).` });
  res.json(await shapeRequest(user, updated));
});

/** GET /api/requests/:id/similar — (officer) other open reports of the same problem at the same place, to merge duplicates. */
router.get("/:id/similar", requireUser(OFFICER_ROLE), async (req, res) => {
  const request = await visibleRequest(req);
  const found = await similarOpen(request.category, request.location, { request_id: mongoose.trusted({ $ne: request.request_id }) });
  res.json(found.map((r) => ({ request_id: r.request_id, request_reference: r.request_reference, status: r.status, reporter: r.reporter, description: r.description.slice(0, 160), created_at: r.created_at })));
});

/** PUT /api/requests/:id/merge  { into_request_id } — (officer) this report is a duplicate of another open one: it is closed and its student(s) follow the other. */
router.put("/:id/merge", requireUser(OFFICER_ROLE), async (req, res) => {
  const id = idParam(req.params.id, "Request not found.");
  const intoId = Number(req.body?.into_request_id);
  if (!Number.isInteger(intoId) || intoId === id) fail("Choose another request to merge into.", 422);
  const [dup, target] = await Promise.all([Request.findOne({ request_id: id }).lean(), Request.findOne({ request_id: intoId }).lean()]);
  if (!dup || !target) notFound();
  if (FINISHED_STATUSES.includes(dup.status) || FINISHED_STATUSES.includes(target.status)) fail("Only open requests can be merged.", 409, "bad_state");

  // The duplicate's students become followers of the main report (nobody is added twice).
  const known = new Set([target.reporter_id, ...(target.supporters ?? []).map((s) => s.user_id)]);
  const newcomers = [{ user_id: dup.reporter_id, name: dup.reporter }, ...(dup.supporters ?? [])].filter((s) => !known.has(s.user_id)).map((s) => ({ user_id: s.user_id, name: s.name, at: new Date() }));
  const updatedTarget = await Request.findOneAndUpdate(
    { request_id: intoId, status: target.status },
    { $push: { supporters: { $each: newcomers }, history: historyEntry(target.status, `${dup.request_reference} (same problem) was merged into this request.`, req.user) } },
    { new: true },
  ).lean();
  if (!updatedTarget) conflict();
  const closed = await Request.findOneAndUpdate(
    { request_id: id, status: dup.status },
    { $set: { status: "Closed", duplicate_of: intoId, duplicate_of_reference: target.request_reference, images: [], photos_removed_at: new Date() }, $unset: { video: 1, resolution_proof: 1, resolution_video: 1 },
      $push: { history: historyEntry("Closed", `Merged into ${target.request_reference} as a duplicate.`, req.user) } },
    { new: true },
  ).lean();
  if (!closed) conflict();
  await removeStored(...[...(dup.images ?? []), dup.video, dup.resolution_proof, dup.resolution_video].filter(Boolean).map((f) => f.file));
  await notifyReporters(dup, { type: "request_merged", request_id: intoId, message: `Your request ${dup.request_reference} describes the same problem as ${target.request_reference}. They were merged, and you will receive all updates from ${target.request_reference}.` });
  if (dup.technician_id) await notify(dup.technician_id, { type: "request_unassigned", message: `Request ${dup.request_reference} was merged into ${target.request_reference}.` });
  res.json(await shapeRequest(req.user, updatedTarget));
});

export default router;
