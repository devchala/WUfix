/** Student directory CSV preview and import (IDs must be WU + 7 digits). */
import { api } from "../../services/api.js";
import { render } from "../../core/router.js";
import { $, esc } from "../../utils/dom.js";
import { toast } from "../../utils/ui.js";
import { STUDENT_ID_HINT, isValidStudentId, normalizeStudentId } from "../../utils/validators.js";

const REQUIRED = ["ID", "First Name", "Middle Name", "Last Name", "Department", "Year"];
let validRows = [];

/** Minimal RFC-4180 style parser (handles quoted cells, commas and doubled quotes). */
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"') { if (source[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell.trim()); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      row.push(cell.trim()); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ""));
}

function validateRow(row, seenIds) {
  const issues = REQUIRED.filter((key) => !row[key]).map((key) => `Missing ${key}`);
  if (row.ID && !isValidStudentId(row.ID)) issues.push(`ID must be ${STUDENT_ID_HINT}`);
  if (row.ID && seenIds.has(normalizeStudentId(row.ID))) issues.push("Duplicate ID");
  seenIds.add(normalizeStudentId(row.ID));
  if (row.Year && !/^[1-6]$/.test(row.Year)) issues.push("Invalid year");
  return issues;
}

export async function previewCSV(event) {
  const file = event.target.files[0];
  if (!file) return;

  const lines = parseCsv(await file.text());
  const headers = lines.shift() || [];
  const missing = REQUIRED.filter((name) => !headers.includes(name));
  const seen = new Set();

  const rows = lines.map((cells, index) => {
    const row = Object.fromEntries(headers.map((h, j) => [h, cells[j] || ""]));
    return { ...row, ID: normalizeStudentId(row.ID), _issues: validateRow(row, seen), _line: index + 2 };
  });
  validRows = missing.length ? [] : rows.filter((r) => !r._issues.length);

  const banner = missing.length
    ? `<div class="alert alert-danger">Missing columns: ${esc(missing.join(", "))}</div>`
    : `<div class="alert alert-success">Headers are valid. ${validRows.length} of ${rows.length} rows are ready to import.</div>`;

  $("#directoryPreview").innerHTML = `${banner}
    <div class="table-responsive"><table class="table table-sm">
      <thead><tr>${REQUIRED.map((x) => `<th>${x}</th>`).join("")}<th>Validation</th></tr></thead>
      <tbody>${rows.slice(0, 30).map((r) => `
        <tr>${REQUIRED.map((k) => `<td>${esc(r[k])}</td>`).join("")}
        <td>${r._issues.length ? `<span class="text-danger">${esc(r._issues.join(", "))}</span>` : `<span class="text-success">Valid</span>`}</td></tr>`).join("")}
      </tbody></table></div>`;
  $("#confirmImport").disabled = !validRows.length;
}

export async function confirmCSVImport() {
  const result = await api.importDirectory(validRows);
  validRows = [];
  toast(`${result.imported} student records imported.`);
  render("directory");
}

export function wireDirectory() {
  $("#directoryFile")?.addEventListener("change", previewCSV);
  $("#confirmImport")?.addEventListener("click", confirmCSVImport);
}
