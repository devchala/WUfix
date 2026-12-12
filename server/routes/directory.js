import { Router } from "express";
import { LIMITS } from "../config/constants.js";
import { requireUser } from "../middleware/auth.js";
import { DirectoryEntry } from "../models/index.js";
import { fail } from "../utils/ApiError.js";
import { isValidStudentId, normalizeStudentId, text } from "../utils/validators.js";

const router = Router();

/** POST /api/directory  { rows: [{ ID, "First Name", "Middle Name", "Last Name", Department, Year }] } — administrator only. */
router.post("/", requireUser("Administrator"), async (req, res) => {
  const rows = req.body?.rows;
  if (!Array.isArray(rows) || !rows.length) fail("There are no rows to import.", 422);
  if (rows.length > LIMITS.maxDirectoryRows) fail(`Import at most ${LIMITS.maxDirectoryRows} rows at a time.`, 422);

  const byId = new Map(); // a repeated ID in the same file: the last row wins
  rows.forEach((row, index) => {
    const line = index + 1;
    const entry = {
      student_id: normalizeStudentId(row?.ID),
      first_name: text(row?.["First Name"], 80), middle_name: text(row?.["Middle Name"], 80), last_name: text(row?.["Last Name"], 80),
      department: text(row?.Department, 100), year: Number(text(row?.Year, 3)),
    };
    if (!isValidStudentId(entry.student_id)) fail(`Row ${line}: the ID must be WU followed by exactly 7 digits.`, 422);
    if (!entry.first_name || !entry.middle_name || !entry.last_name || !entry.department) fail(`Row ${line}: a required value is missing.`, 422);
    if (!Number.isInteger(entry.year) || entry.year < 1 || entry.year > 6) fail(`Row ${line}: the year must be 1 to 6.`, 422);
    byId.set(entry.student_id, entry);
  });

  await DirectoryEntry.bulkWrite(
    [...byId.values()].map((entry) => ({
      updateOne: { filter: { student_id: entry.student_id }, update: { $set: { ...entry, imported_by: req.user.user_id } }, upsert: true },
    })),
  );
  res.json({ imported: byId.size });
});

export default router;
