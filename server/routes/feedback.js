import { Router } from "express";
import { LIMITS } from "../config/constants.js";
import { requireUser } from "../middleware/auth.js";
import { Feedback, Request } from "../models/index.js";
import { purgeRequestPhotosIfDone } from "../services/photos.js";
import { fail } from "../utils/ApiError.js";
import { text } from "../utils/validators.js";

const router = Router();

/** POST /api/feedback  { request_id, rating, comment } — the reporter, once per resolved/closed request. */
router.post("/", requireUser("Student", "Staff"), async (req, res) => {
  const user = req.user;
  const requestId = Number(req.body?.request_id);
  const request = Number.isSafeInteger(requestId) ? await Request.findOne({ request_id: requestId }).lean() : null;
  if (!request || request.reporter_id !== user.user_id) fail("Request not found.", 404, "not_found");
  if (!["Resolved", "Closed"].includes(request.status)) fail("Feedback opens once the work is resolved.", 409, "bad_state");

  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail("Choose a rating from 1 to 5.", 422);

  try {
    await Feedback.create({ request_id: request.request_id, user_id: user.user_id, rating, comment: text(req.body?.comment, LIMITS.maxFeedbackComment) });
  } catch (error) {
    if (error?.code === 11000) fail("You have already sent feedback for this request.", 409, "duplicate");
    throw error;
  }
  await purgeRequestPhotosIfDone(request.request_id); // closed + feedback → the pictures are deleted
  res.status(201).json({ ok: true });
});

export default router;
