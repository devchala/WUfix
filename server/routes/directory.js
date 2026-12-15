import { Router } from "express";
import { LIMITS } from "../config/constants.js";
import { requireUser } from "../middleware/auth.js";
import { spreadsheetFile } from "../middleware/upload.js";
import { importStudents } from "../services/bulkStudents.js";
import { readStudentWorkbook } from "../services/spreadsheet.js";
import { fail } from "../utils/ApiError.js";

const router = Router();

/** POST /api/directory/parse (multipart "file": .xlsx) → { rows, columns, missing } — the page then previews and validates them like a CSV. */
router.post("/parse", requireUser("Administrator"), spreadsheetFile, async (req, res) => {
  if (!req.file) fail("Choose an Excel (.xlsx) file.", 422, "bad_file");
  res.json(await readStudentWorkbook(req.file.buffer));
});

/**
 * POST /api/directory  { rows: [{ ID, "First Name", "Middle Name", "Last Name", Department, Year, Email?, Password? }] } — administrator only.
 * → { imported, created, directory_only, skipped: [{line, student_id, email, reason}], credentials: [{student_id, name, email, password}] }
 */
router.post("/", requireUser("Administrator"), async (req, res) => {
  const rows = req.body?.rows;
  if (!Array.isArray(rows) || !rows.length) fail("There are no rows to import.", 422);
  if (rows.length > LIMITS.maxDirectoryRows) fail(`Import at most ${LIMITS.maxDirectoryRows} rows at a time.`, 422);
  res.json(await importStudents(rows, req.user.user_id));
});

export default router;
