/** Column names of the student import (CSV and Excel) and the header spellings that are accepted for each. */
export const REQUIRED_COLUMNS = ["ID", "First Name", "Middle Name", "Last Name", "Department", "Year"];
export const OPTIONAL_COLUMNS = ["Email", "Password"];
export const MAX_IMPORT_ROWS = 1000;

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

/** "first_name", "First name" and "FIRST NAME" all mean "First Name"; unknown headers return null and are ignored. */
export const canonicalHeader = (name) => ALIASES[String(name ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")] ?? null;

/** One CSV cell, safe to open in Excel: values that start with = + - @ would be run as formulas, so they get a leading quote. */
export const csvCell = (value) => {
  const text = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Starts a download of `text` as a .csv file (opens correctly in Excel, including non-English names). */
export function downloadCsv(filename, lines) {
  const blob = new Blob(["\uFEFF", lines.map((cells) => cells.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}
