/**
 * Notification rules live here (and only here): the browser never creates notifications.
 * A failure to notify is logged but never makes the main action fail.
 */
import mongoose from "mongoose";
import { Notification, User } from "../models/index.js";
import { nextSeq } from "../utils/ids.js";

async function insert(recipientIds, { type, message, request_id = null }) {
  const wanted = [...new Set(recipientIds.filter((id) => id !== null && id !== undefined))];
  if (!wanted.length) return;
  try {
    // An account an administrator deleted must not collect notifications.
    const existing = new Set((await User.find({ user_id: mongoose.trusted({ $in: wanted }) }).select("user_id").lean()).map((u) => u.user_id));
    const ids = wanted.filter((id) => existing.has(id));
    if (!ids.length) return;
    const last = await nextSeq("notification", ids.length);
    const first = last - ids.length + 1;
    await Notification.insertMany(ids.map((recipient_id, i) => ({ notification_id: first + i, recipient_id, request_id, type, message })));
  } catch (error) {
    console.error("[notify] could not create notification:", error);
  }
}

export const notify = (recipientId, payload) => insert([recipientId], payload);

export async function notifyRole(role, payload) {
  const admins = await User.find({ role, account_status: "Approved" }).select("user_id").lean();
  return insert(admins.map((u) => u.user_id), payload);
}
/** Tells the reporter AND every student who reported the same problem (supporters). */
export const notifyReporters = (request, payload) => insert([request.reporter_id, ...(request.supporters ?? []).map((s) => s.user_id)], payload);
