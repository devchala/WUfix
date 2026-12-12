/** Image attachment validation and previews for the request form. */
import { LIMITS, isAllowedImage } from "../../config/constants.js";
import { session } from "../../core/state.js";
import { $, esc } from "../../utils/dom.js";
import { toast } from "../../utils/ui.js";

export function addFiles(files) {
  for (const file of files) {
    if (!isAllowedImage(file)) {
      toast(`${file.name}: only JPG, PNG or WEBP images are accepted.`, "danger");
      continue;
    }
    if (file.size > LIMITS.maxImageBytes) {
      toast(`${file.name}: file exceeds 5 MB.`, "danger");
      continue;
    }
    if (session.selectedFiles.length >= LIMITS.maxImages) {
      toast(`You can attach up to ${LIMITS.maxImages} images.`, "warning");
      break;
    }
    const duplicate = session.selectedFiles.some((x) => x.name === file.name && x.size === file.size);
    if (!duplicate) session.selectedFiles.push(file);
  }
  renderPreviews();
}

let previewUrls = [];

export function renderPreviews() {
  const host = $("#imagePreviews");
  if (!host) return;
  previewUrls.forEach((url) => URL.revokeObjectURL(url)); // free the previous previews
  previewUrls = session.selectedFiles.map((file) => URL.createObjectURL(file));
  host.innerHTML = session.selectedFiles
    .map((file, index) => `
      <span class="preview-wrap">
        <img class="image-preview" src="${previewUrls[index]}" alt="${esc(file.name)}">
        <button type="button" class="preview-remove" data-remove-file="${index}" aria-label="Remove ${esc(file.name)}">×</button>
      </span>`)
    .join("");
  host.querySelectorAll("[data-remove-file]").forEach((button) =>
    button.addEventListener("click", () => {
      session.selectedFiles.splice(Number(button.dataset.removeFile), 1);
      renderPreviews();
    }),
  );
}
