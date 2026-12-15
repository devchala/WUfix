/**
 * Bulk student import from a CSV or Excel (.xlsx) file.
 * The page previews and validates every row; "Confirm Import" then adds the students to the directory and creates a sign-in account
 * (Approved, ready to use) for every row that has a Gmail address. The server re-checks everything.
 */
import { api } from "../../services/api.js";
import { render } from "../../core/router.js";
import { $, esc } from "../../utils/dom.js";
import { toast, modal } from "../../utils/ui.js";
import { MAX_IMPORT_ROWS, OPTIONAL_COLUMNS, REQUIRED_COLUMNS, canonicalHeader, downloadCsv } from "../../utils/columns.js";
import {
  STUDENT_ID_HINT, isGmail, isStrongPassword, isValidPersonName, isValidStudentId, normalizeEmail, normalizeName, normalizeStudentId,
} from "../../utils/validators.js";

const SHOWN = [...REQUIRED_COLUMNS, "Email"];
let validRows = [];

/** Minimal RFC-4180 style parser (handles quoted cells, commas/semicolons and doubled quotes). */
export function parseCsv(text) {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/, 1)[0] || "";
  const delimiter = firstLine.includes(",") || !firstLine.includes(";") ? "," : ";"; // Excel in some regions saves CSV with ";"
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"') { if (source[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) { row.push(cell.trim()); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      row.push(cell.trim()); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ""));
}

/** Turns CSV text into { rows: [{ID, "First Name", …}], columns, missing } with standard column names. */
function readCsv(text) {
  const lines = parseCsv(text);
  const headers = (lines.shift() || []).map(canonicalHeader);
  const columns = [...new Set(headers.filter(Boolean))];
  const rows = lines.map((cells) => {
    const row = {};
    headers.forEach((name, i) => { if (name && !(name in row)) row[name] = (cells[i] ?? "").trim(); });
    return row;
  });
  return { rows, columns, missing: REQUIRED_COLUMNS.filter((name) => !columns.includes(name)) };
}

function validateRow(row, seenIds, seenEmails) {
  const issues = REQUIRED_COLUMNS.filter((key) => !row[key]).map((key) => `Missing ${key}`);
  if (row.ID && !isValidStudentId(row.ID)) issues.push(`ID must be ${STUDENT_ID_HINT}`);
  if (row.ID && seenIds.has(normalizeStudentId(row.ID))) issues.push("Duplicate ID");
  seenIds.add(normalizeStudentId(row.ID));
  if (row.Year && !/^[1-6]$/.test(row.Year)) issues.push("Year must be 1 to 6");
  if (row.Email) {
    if (!isGmail(row.Email)) issues.push("Gmail must end in @gmail.com");
    else if (seenEmails.has(normalizeEmail(row.Email))) issues.push("Duplicate Gmail");
    seenEmails.add(normalizeEmail(row.Email));
    if (![row["First Name"], row["Middle Name"], row["Last Name"]].every((n) => !n || isValidPersonName(n))) issues.push("Names may contain letters only");
  }
  if (row.Password) {
    if (!row.Email) issues.push("Password needs a Gmail");
    else if (!isStrongPassword(row.Password)) issues.push("Weak password (10–15 characters, upper/lowercase, number, symbol)");
  }
  return issues;
}

const accountCell = (row) => {
  if (row._issues.length) return `<span class="text-danger">${esc(row._issues.join(", "))}</span>`;
  if (!row.Email) return `<span class="muted"><i class="bi bi-journal-text me-1"></i>Directory only</span>`;
  return `<span class="text-success"><i class="bi bi-person-check me-1"></i>Sign-in account</span> <small class="muted">· ${row.Password ? "own password" : "password generated"}</small>`;
};

const alert = (tone, html) => `<div class="alert alert-${tone}">${html}</div>`;

function showPreview({ rows, columns, missing }) {
  const seenIds = new Set(), seenEmails = new Set();
  const prepared = rows.map((r, index) => {
    const row = Object.fromEntries([...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS].map((k) => [k, (r[k] ?? "").toString().trim()]));
    row.ID = normalizeStudentId(row.ID);
    row.Email = normalizeEmail(row.Email);
    for (const key of ["First Name", "Middle Name", "Last Name"]) row[key] = normalizeName(row[key]);
    return { ...row, _issues: validateRow(row, seenIds, seenEmails), _line: index + 2 };
  });
  const tooMany = prepared.length > MAX_IMPORT_ROWS;
  validRows = missing.length || tooMany ? [] : prepared.filter((r) => !r._issues.length);

  const accounts = validRows.filter((r) => r.Email).length;
  let banner;
  if (missing.length) banner = alert("danger", `Missing columns: ${esc(missing.join(", "))}`);
  else if (!prepared.length) banner = alert("warning", "The file has no student rows.");
  else if (tooMany) banner = alert("danger", `This file has ${prepared.length} rows. Import at most ${MAX_IMPORT_ROWS} students at a time — split the file and import it in parts.`);
  else {
    banner = alert("success", `Headers are valid. <strong>${validRows.length}</strong> of ${prepared.length} rows are ready to import: `
      + `<strong>${accounts}</strong> will get a sign-in account, <strong>${validRows.length - accounts}</strong> will be added to the directory only.`);
    if (!columns.includes("Email")) {
      banner += alert("info", "<i class=\"bi bi-info-circle me-2\"></i>The file has no <strong>Email</strong> column, so students are only added to the directory. "
        + "Add a Gmail for each student if they should be able to sign in.");
    }
  }

  $("#directoryPreview").innerHTML = `${banner}
    <div class="table-responsive"><table class="table table-sm">
      <thead><tr>${SHOWN.map((x) => `<th>${x}</th>`).join("")}<th>Account / validation</th></tr></thead>
      <tbody>${prepared.slice(0, 30).map((r) => `
        <tr>${SHOWN.map((k) => `<td>${esc(r[k])}</td>`).join("")}<td>${accountCell(r)}</td></tr>`).join("")}
      </tbody></table></div>
    ${prepared.length > 30 ? `<div class="small muted">Showing the first 30 of ${prepared.length} rows. All rows are checked.</div>` : ""}`;
  $("#confirmImport").disabled = !validRows.length;
}

export async function previewFile(event) {
  const file = event.target.files[0];
  validRows = [];
  $("#confirmImport").disabled = true;
  if (!file) return ($("#directoryPreview").innerHTML = "");

  const name = file.name.toLowerCase();
  const preview = $("#directoryPreview");
  try {
    if (name.endsWith(".csv") || file.type === "text/csv") {
      showPreview(readCsv(await file.text()));
    } else if (name.endsWith(".xlsx")) {
      preview.innerHTML = `<div class="text-center py-4 muted"><span class="spinner-border spinner-border-sm me-2"></span>Reading the Excel file…</div>`;
      showPreview(await api.parseDirectoryFile(file)); // the server unpacks the workbook safely and returns the rows
    } else if (name.endsWith(".xls")) {
      preview.innerHTML = alert("danger", "Old Excel files (.xls) are not supported. Open the file in Excel, choose <strong>Save As → Excel Workbook (.xlsx)</strong> (or CSV), and upload that file.");
    } else {
      preview.innerHTML = alert("danger", "Choose a CSV (.csv) or Excel (.xlsx) file.");
    }
  } catch (error) {
    preview.innerHTML = alert("danger", esc(error?.message || "The file could not be read."));
  }
}

const importPayload = (row) => ({
  ID: row.ID, "First Name": row["First Name"], "Middle Name": row["Middle Name"], "Last Name": row["Last Name"],
  Department: row.Department, Year: row.Year, Email: row.Email, Password: row.Password,
});

function showResult(result) {
  const skipped = result.skipped || [];
  const credentials = result.credentials || [];
  modal(
    "Import finished",
    `<ul class="list-unstyled mb-3">
       <li class="mb-1"><i class="bi bi-person-check text-success me-2"></i><strong>${result.created}</strong> student account${result.created === 1 ? "" : "s"} created — they can sign in now.</li>
       <li class="mb-1"><i class="bi bi-journal-text text-primary me-2"></i><strong>${result.imported}</strong> record${result.imported === 1 ? "" : "s"} saved in the student directory${result.directory_only ? ` (${result.directory_only} without Gmail)` : ""}.</li>
       ${skipped.length ? `<li><i class="bi bi-exclamation-triangle text-warning me-2"></i><strong>${skipped.length}</strong> account${skipped.length === 1 ? " was" : "s were"} not created:</li>` : ""}
     </ul>
     ${skipped.length ? `<div class="table-responsive mb-3" style="max-height:200px"><table class="table table-sm mb-0"><tbody>${skipped.slice(0, 50).map((s) => `
        <tr><td class="text-nowrap">Row ${s.line + 1}</td><td>${esc(s.student_id)}</td><td>${esc(s.reason)}</td></tr>`).join("")}</tbody></table></div>
        ${skipped.length > 50 ? `<div class="small muted mb-3">Showing the first 50.</div>` : ""}` : ""}
     ${credentials.length ? `<div class="alert alert-warning mb-0"><i class="bi bi-key me-2"></i><strong>${credentials.length}</strong> temporary password${credentials.length === 1 ? " was" : "s were"} generated.
        <strong>Download the list now</strong> — for security the passwords are not shown again. Give each student their Gmail and password privately.</div>` : ""}`,
    `${credentials.length ? `<button class="btn btn-primary me-auto" id="downloadCredentials"><i class="bi bi-download me-1"></i>Download sign-in details (CSV)</button>` : ""}
     <button class="btn btn-light" data-bs-dismiss="modal">Close</button>`,
  );
  $("#downloadCredentials")?.addEventListener("click", () =>
    downloadCsv("wufix-student-sign-in-details.csv", [
      ["Student ID", "Name", "Gmail", "Temporary password"],
      ...credentials.map((c) => [c.student_id, c.name, c.email, c.password]),
    ]));
}

export async function confirmImport() {
  const button = $("#confirmImport");
  const rows = validRows.map(importPayload);
  if (!rows.length) return;
  button.disabled = true;
  button.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Importing…';
  let result;
  try {
    result = await api.importDirectory(rows);
  } catch (error) {
    button.disabled = false;
    button.textContent = "Confirm Import";
    return toast(error?.message || "The import failed.", "danger");
  }
  validRows = [];
  await render("directory"); // clears the file and the preview
  toast(`${result.created} account${result.created === 1 ? "" : "s"} created, ${result.imported} directory record${result.imported === 1 ? "" : "s"} saved.`);
  showResult(result);
}

export function wireDirectory() {
  $("#directoryFile")?.addEventListener("change", previewFile);
  $("#confirmImport")?.addEventListener("click", confirmImport);
  $("#downloadTemplate")?.addEventListener("click", () =>
    downloadCsv("wufix-student-template.csv", [
      [...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS],
      ["WU1234567", "Abel", "Girma", "Tadesse", "Computer Science", "2", "abel.tadesse@gmail.com", ""],
    ]));
}
