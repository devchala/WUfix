/**
 * Notification rules live here (and only here): the browser never creates notifications.
 * A failure to notify is logged but never makes the main action fail.
 */
import { Notification, User } from "../models/index.js";
import { nextSeq } from "../utils/ids.js";

async function insert(recipientIds, { type, message, request_id = null }) {
  const ids = [...new Set(recipientIds.filter((id) => id !== null && id !== undefined))];
  if (!ids.length) return;
  try {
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
