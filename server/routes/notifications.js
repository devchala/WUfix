import { Router } from "express";
import { requireUser } from "../middleware/auth.js";
import { Notification } from "../models/index.js";
import { fail } from "../utils/ApiError.js";
import { idParam } from "../utils/ids.js";

const router = Router();
router.use(requireUser()); // every notification route is about the signed-in person's OWN notifications

const shape = (n) => ({
  notification_id: n.notification_id, recipient_id: n.recipient_id, request_id: n.request_id ?? null,
  type: n.type, message: n.message, is_read: n.is_read, created_at: n.created_at,
});

/** GET /api/notifications — newest first (the latest 200). */
router.get("/", async (req, res) => {
  const items = await Notification.find({ recipient_id: req.user.user_id }).sort({ created_at: -1, notification_id: -1 }).limit(200).lean();
  res.json(items.map(shape));
});

/** PUT /api/notifications/read-all */
router.put("/read-all", async (req, res) => {
  await Notification.updateMany({ recipient_id: req.user.user_id, is_read: false }, { $set: { is_read: true } });
  res.json({ ok: true });
});

/** PUT /api/notifications/:id — marks one of MY notifications as read. */
router.put("/:id", async (req, res) => {
  const id = idParam(req.params.id, "Notification not found.");
  const note = await Notification.findOneAndUpdate({ notification_id: id, recipient_id: req.user.user_id }, { $set: { is_read: true } }, { new: true }).lean();
  if (!note) fail("Notification not found.", 404, "not_found");
  res.json(shape(note));
});

export default router;
