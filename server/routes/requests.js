import { Router } from "express";
import { FINISHED_STATUSES, LIMITS, PRIORITIES } from "../config/constants.js";
import { requireUser } from "../middleware/auth.js";
import { proofPhoto, requestPhotos } from "../middleware/upload.js";
import { Request, User } from "../models/index.js";
import { removeStored, saveImage } from "../services/files.js";
import { purgeRequestPhotosIfDone } from "../services/photos.js";
import { notify, notifyRole } from "../services/notify.js";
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

/** GET /api/requests — only what the caller may see (reporter: own · technician: assigned · administrator/management: all). */
router.get("/", requireUser(), async (req, res) => {
  const { role, user_id } = req.user;
  const filter = role === "Technician" ? { technician_id: user_id } : role === "Administrator" || role === "Management" ? {} : { reporter_id: user_id };
  const requests = await Request.find(filter).select("-history").sort({ updated_at: -1, request_id: -1 }).lean();
  res.json(await Promise.all(requests.map((r) => shapeRequest(req.user, r))));
});

/** GET /api/requests/:id — full detail (photos and completion proof never go to Management). */
router.get("/:id", requireUser(), async (req, res) => {
  res.json(await shapeRequest(req.user, await visibleRequest(req), { detail: true }));
});

/** GET /api/requests/:id/files/:file — a photo, with the SAME visibility rule as the request itself. */
router.get("/:id/files/:file", requireUser(), async (req, res) => {
  const request = await visibleRequest(req);
  if (!canSeePhotos(req.user) || !isStoredName(req.params.file)) notFound();
  const stored = [...(request.images ?? []), request.resolution_proof].find((f) => f?.file === req.params.file);
  if (!stored) notFound();
  await sendStoredImage(res, stored.file);
});

/** POST /api/requests (multipart: category, location, priority, description, latitude?, longitude?, images[]) */
router.post("/", requireUser("Student", "Staff"), requestPhotos, async (req, res) => {
  const user = req.user;
  const body = req.body ?? {};
  const category = text(body.category, 100);
  const location = text(body.location, 200);
  const description = typeof body.description === "string" ? body.description.trim() : "";
  if (!category || !location || !description) fail("Category, location and description are required.", 422);
  if (description.length > LIMITS.maxDescription) fail("The description is too long.", 422);
  if (!PRIORITIES.includes(body.priority)) fail("Choose a priority.", 422);
  const coordinates = parseCoordinates(body);
  const files = req.files ?? [];

  const images = [];
  try {
    for (const file of files) images.push(await saveImage(file, { label: file.originalname || "Image", maxBytes: LIMITS.maxImageBytes }));

    const year = new Date().getFullYear();
    const sequence = await nextSeq(`request-ref-${year}`);
    const request = await Request.create({
      request_id: await nextSeq("request"),
      request_reference: `WUF-${year}-${String(sequence).padStart(4, "0")}`,
      reporter_id: user.user_id, reporter: user.full_name,
      category, location, description, priority: body.priority, ...coordinates,
      status: "Submitted", images,
      history: [historyEntry("Submitted", "Request submitted.", user)],
    });

    await notifyRole("Administrator", {
      type: "request_submitted", request_id: request.request_id,
      message: `New request ${request.request_reference} (${category} · ${location}) was submitted by ${user.full_name}${images.length ? ` with ${images.length} photo${images.length > 1 ? "s" : ""}` : ""}.`,
    });
    res.status(201).json(await shapeRequest(user, request.toObject()));
  } catch (error) {
    await removeStored(...images.map((i) => i.file)); // nothing is kept for a request that was not saved
    throw error;
  }
});

/** PUT /api/requests/:id/assign  { technician_id, priority } — administrator assigns / re-assigns / changes priority. */
router.put("/:id/assign", requireUser("Administrator"), async (req, res) => {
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
    await notify(updated.reporter_id, {
      type: "status_changed", request_id: id, message: `Your request ${updated.request_reference} has been assigned to ${technician.full_name}.`,
    });
  } else {
    await notify(technician.user_id, { type: "request_updated", request_id: id, message: `The priority of ${updated.request_reference} was changed to ${priority}.` });
  }
  res.json(await shapeRequest(admin, updated));
});

/** POST /api/requests/:id/resolution (multipart: status, resolution_notes, resolution_proof) — the ASSIGNED technician only. */
router.post("/:id/resolution", requireUser("Technician"), proofPhoto, async (req, res) => {
  const tech = req.user;
  const id = idParam(req.params.id, "Request not found.");
  const request = await Request.findOne({ request_id: id }).lean();
  if (!request || request.technician_id !== tech.user_id) notFound();
  if (FINISHED_STATUSES.includes(request.status)) fail(`This request is already ${request.status.toLowerCase()}.`, 409, "bad_state");

  const status = req.body?.status;
  if (status !== "In Progress" && status !== "Resolved") fail("Choose In Progress or Resolved.", 422);
  const notes = typeof req.body?.resolution_notes === "string" ? req.body.resolution_notes.trim() : "";
  if (notes.length > LIMITS.maxResolutionNotes) fail("The notes are too long.", 422);
  if (status === "Resolved") {
    if (!notes) fail("Resolution notes are required before resolving.", 422);
    if (!req.file) fail("Please attach a photo of the completed work before resolving.", 422);
  }

  const proof = req.file ? await saveImage(req.file, { label: "Completion photo", maxBytes: LIMITS.maxImageBytes }) : null;
  const set = { status };
  if (notes) set.resolution_notes = notes;
  if (proof) set.resolution_proof = proof;
  const note = notes || (status === "In Progress" ? "Technician started work." : "Work completed.");

  const updated = await Request.findOneAndUpdate(
    { request_id: id, technician_id: tech.user_id, status: request.status },
    { $set: set, $push: { history: historyEntry(status, note, tech) } },
    { new: true },
  ).lean();
  if (!updated) {
    await removeStored(proof?.file);
    conflict();
  }
  if (proof) await removeStored(request.resolution_proof?.file); // the replaced completion photo

  if (status !== request.status) {
    if (status === "Resolved") {
      await notify(updated.reporter_id, {
        type: "request_resolved", request_id: id,
        message: `Your request ${updated.request_reference} has been resolved. Open it to see the completion photo and leave feedback.`,
      });
      await notifyRole("Administrator", {
        type: "request_resolved", request_id: id, message: `${tech.full_name} marked ${updated.request_reference} as Resolved. Review it and close the request.`,
      });
    } else {
      await notify(updated.reporter_id, {
        type: "status_changed", request_id: id, message: `Work has started on your request ${updated.request_reference}. Status: In Progress.`,
      });
    }
  }
  res.json(await shapeRequest(tech, updated));
});

/** PUT /api/requests/:id/close — administrator closes a request; the reporter is notified. */
router.put("/:id/close", requireUser("Administrator"), async (req, res) => {
  const id = idParam(req.params.id, "Request not found.");
  const request = await Request.findOne({ request_id: id }).lean();
  if (!request) notFound();
  if (["Closed", "Rejected"].includes(request.status)) fail(`This request is already ${request.status.toLowerCase()}.`, 409, "bad_state");

  const updated = await Request.findOneAndUpdate(
    { request_id: id, status: request.status },
    { $set: { status: "Closed" }, $push: { history: historyEntry("Closed", "Request closed by the administrator.", req.user) } },
    { new: true },
  ).lean();
  if (!updated) conflict();

  await notify(updated.reporter_id, {
    type: "request_closed", request_id: id, message: `Your request ${updated.request_reference} has been closed. Thank you for reporting it.`,
  });
  // Verified and closed: if the reporter already sent feedback, the pictures are no longer needed.
  const purged = await purgeRequestPhotosIfDone(id);
  res.json(await shapeRequest(req.user, purged ? await Request.findOne({ request_id: id }).lean() : updated));
});

export default router;
