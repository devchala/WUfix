/**
 * Keeps database storage small: the pictures of a report (the reporter's photos and the technician's completion photo)
 * are deleted as soon as BOTH are true —
 *   1. the reporter has sent feedback, and
 *   2. the administrator has verified the work and closed the request.
 * The request itself, its history and the feedback stay; only the pictures go. Safe to call any number of times.
 */
import { Feedback, Request } from "../models/index.js";
import { removeStored } from "./files.js";

export async function purgeRequestPhotosIfDone(requestId) {
  try {
    const request = await Request.findOne({ request_id: requestId }).lean();
    if (!request || request.status !== "Closed") return false;
    if (!(await Feedback.exists({ request_id: requestId }))) return false;

    const files = [...(request.images ?? []), request.resolution_proof, request.video, request.resolution_video].filter((f) => f?.file).map((f) => f.file);
    if (!files.length) return false;

    await Request.updateOne(
      { request_id: requestId },
      { $set: { images: [], photos_removed_at: new Date() }, $unset: { resolution_proof: 1, video: 1, resolution_video: 1 } },
    );
    await removeStored(...files);
    return true;
  } catch (error) {
    console.error("[photos] could not delete the pictures of a finished request:", error); // never makes the main action fail
    return false;
  }
}
