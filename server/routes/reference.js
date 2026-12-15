import { Router } from "express";
import { requireUser } from "../middleware/auth.js";
import { Reference } from "../models/index.js";

const router = Router();

/** GET /api/reference → { departments, categories, locations } */
router.get("/", requireUser(), async (_req, res) => {
  const lists = await Reference.find().lean();
  const out = { departments: [], categories: [], locations: [] };
  lists.forEach((list) => { if (list.key in out) out[list.key] = list.values; });
  res.json(out);
});

export default router;
