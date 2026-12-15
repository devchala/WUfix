/** Input rules used by registration, the directory import and the forms. */

export const PASSWORD_RULES = { min: 10, max: 15 };

/** Student ID: the letters "WU" followed by exactly seven digits (e.g. WU1234567). */
export const STUDENT_ID_PATTERN = /^WU\d{7}$/;
export const STUDENT_ID_HINT = "WU followed by exactly 7 digits (for example WU1234567)";
export const GMAIL_PATTERN = /^[^\s@]+@gmail\.com$/i;

export const normalizeStudentId = (value) => String(value ?? "").trim().toUpperCase();
export const isValidStudentId = (value) => STUDENT_ID_PATTERN.test(normalizeStudentId(value));
export const isGmail = (value) => GMAIL_PATTERN.test(String(value ?? "").trim());

/** Which password requirements are met. */
export function passwordChecks(password = "") {
  return {
    length: password.length >= PASSWORD_RULES.min && password.length <= PASSWORD_RULES.max,
    mixedCase: /[a-z]/.test(password) && /[A-Z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };
}
export const passwordScore = (password) => Object.values(passwordChecks(password)).filter(Boolean).length;
export const isStrongPassword = (password) => passwordScore(password) === 4;

/** Person names: letters (any script), spaces and . ' - only; 1–80 characters (initials are fine). */
export const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]{0,79}$/u;
export const normalizeName = (value) => String(value ?? "").trim().replace(/\s+/g, " ");
export const isValidPersonName = (value) => NAME_PATTERN.test(normalizeName(value));
export const normalizeEmail = (value) => String(value ?? "").trim().toLowerCase();
