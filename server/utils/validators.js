/** Input rules (same as public/js/utils/validators.js, enforced again on the server). */
import { PASSWORD_RULES } from "../config/constants.js";

export const STUDENT_ID_PATTERN = /^WU\d{7}$/;
export const GMAIL_PATTERN = /^[^\s@]+@gmail\.com$/i;
export const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]{0,79}$/u;

export const normalizeStudentId = (v) => String(v ?? "").trim().toUpperCase();
export const isValidStudentId = (v) => STUDENT_ID_PATTERN.test(normalizeStudentId(v));
export const isGmail = (v) => GMAIL_PATTERN.test(String(v ?? "").trim());
export const normalizeEmail = (v) => String(v ?? "").trim().toLowerCase();
export const normalizeName = (v) => String(v ?? "").trim().replace(/\s+/g, " ");
export const isValidPersonName = (v) => NAME_PATTERN.test(normalizeName(v));

export function isStrongPassword(password) {
  const p = typeof password === "string" ? password : "";
  return p.length >= PASSWORD_RULES.min && p.length <= PASSWORD_RULES.max
    && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p);
}
export const PASSWORD_MESSAGE =
  `Password must be ${PASSWORD_RULES.min}–${PASSWORD_RULES.max} characters with upper/lowercase letters, a number and a symbol.`;

/** Plain strings only: objects/arrays from a request body must never reach a database query. */
export const text = (value, max = 500) => (typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, max) : "");
