/** Toasts and the shared Bootstrap modal. `bootstrap` is the global from the CDN bundle. */
import { $, esc } from "./dom.js";

export function toast(message, type = "success") {
  const id = `t${Date.now()}${Math.floor(Math.random() * 1000)}`;
  $("#toastArea").insertAdjacentHTML(
    "beforeend",
    `<div id="${id}" class="toast align-items-center text-bg-${type} border-0" role="alert">
       <div class="d-flex">
         <div class="toast-body">${esc(message)}</div>
         <button class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
       </div>
     </div>`,
  );
  const el = document.getElementById(id);
  new bootstrap.Toast(el, { delay: 3200 }).show();
  el.addEventListener("hidden.bs.toast", () => el.remove());
}

/** `title` is escaped; `body` and `footer` are trusted HTML written by the app. */
export function modal(title, body, footer = "") {
  $("#modalContent").innerHTML = `
    <div class="modal-header">
      <h5 class="modal-title">${esc(title)}</h5>
      <button class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
    </div>
    <div class="modal-body">${body}</div>
    ${footer ? `<div class="modal-footer">${footer}</div>` : ""}`;
  bootstrap.Modal.getOrCreateInstance("#appModal").show();
}

export const hideModal = () => bootstrap.Modal.getInstance($("#appModal"))?.hide();

/** Copies text to the clipboard; resolves to true when it worked. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = Object.assign(document.createElement("textarea"), { value: text });
    area.style.cssText = "position:fixed;opacity:0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}
