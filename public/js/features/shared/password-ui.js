/** Reusable password UI: show/hide button, requirement checklist and a strong-password generator. */
import { PASSWORD_RULES, passwordChecks } from "../../utils/validators.js";
import { $$ } from "../../utils/dom.js";

/** Password input with a show/hide eye button (the click is handled once, in core/events.js). */
export const passwordFieldMarkup = ({ id, name, autocomplete = "new-password", placeholder = "", required = true, describedBy = "" }) => `
  <div class="input-group password-group">
    <input class="form-control" type="password" id="${id}" name="${name}" autocomplete="${autocomplete}"
           maxlength="${PASSWORD_RULES.max}" ${required ? "required" : ""} placeholder="${placeholder}"
           ${describedBy ? `aria-describedby="${describedBy}"` : ""} spellcheck="false" autocapitalize="off">
    <button type="button" class="btn btn-outline-secondary" data-toggle-password="#${id}" aria-label="Show password" aria-pressed="false">
      <i class="bi bi-eye"></i>
    </button>
  </div>`;

export const passwordRulesMarkup = (id = "passwordRules") => `
  <ul class="password-rules list-unstyled mt-2 mb-0" id="${id}" aria-label="Password requirements">
    <li data-rule="length"><i class="bi bi-circle"></i>${PASSWORD_RULES.min}–${PASSWORD_RULES.max} characters</li>
    <li data-rule="mixedCase"><i class="bi bi-circle"></i>Upper &amp; lowercase</li>
    <li data-rule="number"><i class="bi bi-circle"></i>A number</li>
    <li data-rule="symbol"><i class="bi bi-circle"></i>A symbol</li>
  </ul>`;

/** Ticks the checklist items that the given password satisfies. */
export function updatePasswordRules(listSelector, password) {
  const checks = passwordChecks(password);
  $$(`${listSelector} li`).forEach((item) => {
    const ok = checks[item.dataset.rule];
    item.classList.toggle("ok", ok);
    item.querySelector("i").className = `bi ${ok ? "bi-check-circle-fill" : "bi-circle"}`;
  });
}

/** Show or hide the password in the field next to the clicked eye button. */
export function togglePasswordVisibility(button) {
  const input = document.querySelector(button.dataset.togglePassword);
  if (!input) return;
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  button.setAttribute("aria-pressed", String(show));
  button.setAttribute("aria-label", show ? "Hide password" : "Show password");
  button.querySelector("i").className = `bi ${show ? "bi-eye-slash" : "bi-eye"}`;
}

/* ---- Generator ---------------------------------------------------------------- */

const POOLS = {
  upper: "ABCDEFGHJKLMNPQRSTUVWXYZ",   // no I / O
  lower: "abcdefghijkmnpqrstuvwxyz",   // no l
  digit: "23456789",                   // no 0 / 1
  symbol: "!@#$%&*?",
};

/** Uniform random integer in [0, max) without modulo bias. */
function randomInt(max) {
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer); while (buffer[0] >= limit);
  return buffer[0] % max;
}

/** A readable password that always satisfies the policy (default 12 characters). */
export function generatePassword(length = 12) {
  const size = Math.min(Math.max(length, PASSWORD_RULES.min), PASSWORD_RULES.max);
  const all = Object.values(POOLS).join("");
  const chars = Object.values(POOLS).map((pool) => pool[randomInt(pool.length)]); // one of each class
  while (chars.length < size) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {                                    // Fisher–Yates shuffle
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
