/** Small DOM and text helpers. */
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Escape text before inserting it into HTML. */
export const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const initials = (name) =>
  String(name || "WU").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

export const fullName = (user) =>
  user.full_name || [user.first_name, user.middle_name, user.last_name].filter(Boolean).join(" ");

/** Current value of a form control found by selector ("" when missing). */
export const valueOf = (selector) => $(selector)?.value ?? "";
