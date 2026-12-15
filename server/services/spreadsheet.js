/**
 * Reads the student list from an Excel workbook (.xlsx) and returns it with the same column names as the CSV template.
 * Files are untrusted input, so before parsing we refuse anything that is not a real .xlsx or that would expand into
 * something huge (a "zip bomb": a tiny file that unpacks to hundreds of megabytes).
 */
import { readSheet } from "read-excel-file/node";
import { LIMITS } from "../config/constants.js";
import { fail } from "../utils/ApiError.js";

export const REQUIRED_COLUMNS = ["ID", "First Name", "Middle Name", "Last Name", "Department", "Year"];
export const OPTIONAL_COLUMNS = ["Email", "Password"];

const MAX_ENTRIES = 300;
const MAX_UNPACKED_BYTES = 40 * 1024 * 1024;

/** Header aliases (case, spaces, dashes and underscores are ignored) → the canonical column name. */
const ALIASES = {
  id: "ID", studentid: "ID", idnumber: "ID", studentidnumber: "ID", studentno: "ID",
  firstname: "First Name", first: "First Name", givenname: "First Name",
  middlename: "Middle Name", middle: "Middle Name", fathername: "Middle Name",
  lastname: "Last Name", last: "Last Name", surname: "Last Name", familyname: "Last Name",
  department: "Department", dept: "Department",
  year: "Year", yearofstudy: "Year", academicyear: "Year",
  email: "Email", gmail: "Email", emailaddress: "Email", gmailaddress: "Email",
  password: "Password", temporarypassword: "Password", initialpassword: "Password",
};
export const canonicalHeader = (name) => ALIASES[String(name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")] ?? null;

/** Walks the zip's central directory (without unpacking anything) and rejects oversized or malformed archives. */
export function assertSafeWorkbook(buffer) {
  if (buffer.length >= 8 && buffer.readUInt32BE(0) === 0xd0cf11e0) {
    fail("This looks like an old Excel (.xls) file. Open it in Excel, choose Save As → Excel Workbook (.xlsx), and upload that file.", 422, "bad_file");
  }
  if (buffer.length < 22 || buffer.readUInt32LE(0) !== 0x04034b50) fail("This is not a valid Excel (.xlsx) file.", 422, "bad_file");

  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 22 - 65535); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) fail("This Excel file is damaged or incomplete.", 422, "bad_file");

  const entries = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  if (entries === 0xffff || offset === 0xffffffff || entries > MAX_ENTRIES) fail("This Excel file is not supported. Save a simple copy as .xlsx and try again.", 422, "bad_file");

  let unpacked = 0;
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) fail("This Excel file is damaged or incomplete.", 422, "bad_file");
    unpacked += buffer.readUInt32LE(offset + 24);
    if (unpacked > MAX_UNPACKED_BYTES) fail("This Excel file is too large once opened. Split the list into smaller files.", 422, "bad_file");
    offset += 46 + buffer.readUInt16LE(offset + 28) + buffer.readUInt16LE(offset + 30) + buffer.readUInt16LE(offset + 32);
  }
}

const cellText = (value) => {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
};

/** → { rows: [{ ID, "First Name", … }], columns: [found canonical names], missing: [required names not found] } */
export async function readStudentWorkbook(buffer) {
  assertSafeWorkbook(buffer);

  let table;
  try {
    table = await readSheet(buffer); // first worksheet
  } catch {
    fail("The Excel file could not be read. Make sure it is a normal .xlsx workbook.", 422, "bad_file");
  }

  const headerIndex = table.findIndex((row) => row.some((cell) => cellText(cell) !== ""));
  if (headerIndex < 0) fail("The first sheet of this Excel file is empty.", 422, "bad_file");
  const columns = table[headerIndex].map((cell) => canonicalHeader(cellText(cell)));
  const found = [...new Set(columns.filter(Boolean))];

  const rows = [];
  for (const cells of table.slice(headerIndex + 1)) {
    const row = {};
    columns.forEach((name, i) => { if (name && !(name in row)) row[name] = cellText(cells[i]); }); // first column wins if a name repeats
    if (Object.values(row).some((v) => v !== "")) rows.push(row);
    if (rows.length > LIMITS.maxDirectoryRows) fail(`This file has more than ${LIMITS.maxDirectoryRows} students. Split it into smaller files.`, 422, "bad_file");
  }
  return { rows, columns: found, missing: REQUIRED_COLUMNS.filter((name) => !found.includes(name)) };
}
