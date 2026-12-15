import { pageHeading } from "../components/ui-parts.js";
import { MAX_IMPORT_ROWS } from "../utils/columns.js";

export async function directoryView() {
  return `
    ${pageHeading("Bulk Student Import")}
    <div class="card p-4">
      <div class="small muted mb-3">
        <strong>Required columns:</strong> ID, First Name, Middle Name, Last Name, Department, Year. <strong>Optional:</strong> Email, Password.
        A student with a Gmail gets an account; without a Password a temporary one is generated and shown once. Every student must change it at first sign-in.
      </div>
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
        <label class="form-label mb-0" for="directoryFile">Choose a CSV or Excel file</label>
        <button type="button" class="btn btn-sm btn-outline-secondary" id="downloadTemplate"><i class="bi bi-download me-1"></i>Download CSV template</button>
      </div>
      <input class="form-control" id="directoryFile" type="file"
             accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
      <div class="small muted mt-2">Up to ${MAX_IMPORT_ROWS} students per file (.csv or .xlsx).</div>
      <div id="directoryPreview" class="mt-4"></div>
      <div class="d-flex justify-content-end mt-3"><button class="btn btn-primary" id="confirmImport" disabled>Confirm Import</button></div>
    </div>`;
}
