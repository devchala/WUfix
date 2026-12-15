import { isReporterRole } from "../utils/roles.js";
import { Feedback } from "../models/index.js";

/** Who may open a request (same rule for the JSON and for its photos). */
export function canSee(user, request) {
  if (user.role === "Administrator" || user.role === "Management") return true;
  if (user.role === "Technician") return request.technician_id === user.user_id;
  return request.reporter_id === user.user_id;
}

/** Management reads requests but never sees photos. */
export const canSeePhotos = (user) => user.role !== "Management";

const fileUrl = (request, stored) => `/api/requests/${request.request_id}/files/${stored.file}`;
const publicFile = (request, stored) => ({ name: stored.name, type: stored.type, size: stored.size, url: fileUrl(request, stored) });

/** Lists carry only a photo count; the detail call carries the photos (never for Management). */
export async function shapeRequest(user, request, { detail = false } = {}) {
  const images = request.images ?? [];
  const out = {
    request_id: request.request_id,
    request_reference: request.request_reference,
    reporter_id: request.reporter_id,
    reporter: request.reporter,
    category: request.category,
    location: request.location,
    latitude: request.latitude ?? null,
    longitude: request.longitude ?? null,
    description: request.description,
    priority: request.priority,
    status: request.status,
    technician_id: request.technician_id ?? null,
    technician: request.technician ?? null,
    resolution_notes: request.resolution_notes ?? null,
    image_count: images.length,
    has_proof: !!request.resolution_proof?.file,
    photos_removed: !!request.photos_removed_at,
    created_at: request.created_at,
    updated_at: request.updated_at,
  };
  if (!detail) return out;

  out.history = (request.history ?? []).map((h) => ({ status: h.status, note: h.note, actor: h.actor, at: h.at }));
  if (canSeePhotos(user)) {
    out.images = images.map((image) => publicFile(request, image));
    if (request.resolution_proof?.file) out.resolution_proof = publicFile(request, request.resolution_proof);
  }
  if (isReporterRole(user.role)) {
    out.feedback_submitted = !!(await Feedback.exists({ request_id: request.request_id, user_id: user.user_id }));
  }
  return out;
}
