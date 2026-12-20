/** Administrator backup: downloads the completed reports as a CSV file (opens in Excel). Photos and videos are never part of it. */
import { api } from "../../services/api.js";
import { toast } from "../../utils/ui.js";

// A cell that starts with = + - or @ could run as a formula in Excel: a leading apostrophe makes it plain text.
const cell = (value) => {
  let text = String(value ?? "").replace(/\r?\n/g, " ");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export async function exportReports() {
  let rows;
  try {
    rows = await api.listRequests();
  } catch (error) {
    return toast(error?.message || "The reports could not be loaded.", "danger");
  }
  if (!rows.length) return toast("There are no completed reports to download yet.", "warning");
  const head = ["Reference", "Submitted by", "Category", "Location", "Priority", "Status", "Technician", "Description", "Resolution notes", "Submitted", "Last update"];
  const lines = [head, ...rows.map((r) => [r.request_reference, r.reporter, r.category, r.location, r.priority, r.status, r.technician, r.description, r.resolution_notes, r.created_at, r.updated_at])]
    .map((line) => line.map(cell).join(","));
  const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `wufix-completed-reports-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  toast("Backup downloaded.");
}
