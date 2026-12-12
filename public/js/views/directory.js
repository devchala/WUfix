import { pageHeading } from "../components/ui-parts.js";

export async function directoryView() {
  return `
    ${pageHeading("Student Directory Import", "Upload a CSV file with the approved student directory.")}
    <div class="card p-4">
      <div class="alert alert-info">
        <i class="bi bi-info-circle me-2"></i>Required columns: ID, First Name, Middle Name, Last Name, Department, Year.
        Every ID must be <strong>WU</strong> followed by 7 digits (for example <strong>WU1234567</strong>).
      </div>
      <label class="form-label" for="directoryFile">Choose CSV file</label>
      <input class="form-control" id="directoryFile" type="file" accept=".csv,text/csv">
      <div class="small muted mt-2">Excel files should be exported as CSV before importing in this frontend prototype.</div>
      <div id="directoryPreview" class="mt-4"></div>
      <div class="d-flex justify-content-end mt-3"><button class="btn btn-primary" id="confirmImport" disabled>Confirm Import</button></div>
    </div>`;
}
