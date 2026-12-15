/** Validation + normalisation of a student's details (admin "Add student" form and the bulk import share it). */
import { fail } from "../utils/ApiError.js";
import {
  isGmail, isValidPersonName, isValidStudentId, normalizeEmail, normalizeName, normalizeStudentId, text,
} from "../utils/validators.js";

/** Returns clean student fields or throws a 422 ApiError whose message is safe to show to the administrator. */
export function parseStudentFields(data = {}, { prefix = "" } = {}) {
  const p = prefix; // e.g. "Row 7: " in the bulk import
  const first = normalizeName(text(data.first_name, 100));
  const middle = normalizeName(text(data.middle_name, 100));
  const last = normalizeName(text(data.last_name, 100));
  if (![first, middle, last].every(isValidPersonName)) fail(`${p}Enter the first, middle and last name using letters only.`, 422);

  const email = normalizeEmail(text(data.email, 200));
  if (!isGmail(email)) fail(`${p}Use a Gmail address ending in @gmail.com.`, 422);

  const studentId = normalizeStudentId(data.student_id);
  if (!isValidStudentId(studentId)) fail(`${p}The student ID must be WU followed by exactly 7 digits.`, 422);

  const department = text(data.department, 100);
  if (!department) fail(`${p}Department is required.`, 422);
  if (!/^[1-6]$/.test(String(data.year_of_study ?? "").trim())) fail(`${p}The year of study must be 1 to 6.`, 422);

  return {
    first_name: first, middle_name: middle, last_name: last, full_name: [first, middle, last].join(" "),
    email, student_id: studentId, department, year_of_study: Number(String(data.year_of_study).trim()),
  };
}
