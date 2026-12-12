import { Router } from "express";
import { requireUser } from "../middleware/auth.js";
import { Draft } from "../models/index.js";
import { text } from "../utils/validators.js";

const router = Router();
router.use(requireUser("Student", "Staff"));

const shape = (d) => ({
  user_id: d.user_id, category: d.category, location: d.location, priority: d.priority, description: d.description,
  latitude: d.latitude, longitude: d.longitude, image_count: d.image_count, saved_at: d.saved_at,
});

/** GET /api/drafts → the draft, or null */
router.get("/", async (req, res) => {
  const draft = await Draft.findOne({ user_id: req.user.user_id }).lean();
  res.json(draft ? shape(draft) : null);
});

/** PUT /api/drafts — replaces my single draft. Only known fields are kept. */
router.put("/", async (req, res) => {
  const b = req.body ?? {};
  const count = Number(b.image_count);
  const values = {
    category: text(b.category, 100), location: text(b.location, 200), priority: text(b.priority, 20),
    description: text(b.description, 1000), latitude: text(b.latitude, 40), longitude: text(b.longitude, 40),
    image_count: Number.isInteger(count) ? Math.min(Math.max(count, 0), 5) : 0,
  };
  const draft = await Draft.findOneAndUpdate({ user_id: req.user.user_id }, { $set: values }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
  res.json(shape(draft));
});

/** DELETE /api/drafts → 204 */
router.delete("/", async (req, res) => {
  await Draft.deleteOne({ user_id: req.user.user_id });
  res.status(204).end();
});

export default router;
