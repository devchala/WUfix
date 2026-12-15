/**
 * Hero page navigation: highlights the link of the section the visitor is currently reading
 * (How it works / Requirements / Who it's for / FAQ) while scrolling or after clicking a link.
 *
 * A section counts as "current" once its top passes a reading line just below the sticky header, and stays current
 * until the next linked section arrives. Sections without a menu link (e.g. "What each status means") belong to
 * the link above them. Nothing is highlighted on the hero itself or once the visitor reaches the final
 * call-to-action / footer. The URL hash is never touched.
 */
import { $$ } from "../../utils/dom.js";

let stopCurrent = null;

export function initLandingScrollSpy() {
  stopCurrent?.(); // never keep two listeners alive

  const links = $$(".lp-links a[data-scroll]");
  const sections = links.map((link) => document.getElementById(link.dataset.scroll)).filter(Boolean);
  if (!sections.length) return;

  const header = document.querySelector(".lp-nav");
  let shown = undefined; // id currently highlighted
  let queued = false;

  const setActive = (id) => {
    if (id === shown) return;
    shown = id;
    links.forEach((link) => {
      const on = link.dataset.scroll === id;
      link.classList.toggle("active", on);
      if (on) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  };

  const update = () => {
    queued = false;
    if (!links[0].isConnected) return stop(); // the visitor has left the Hero page
    const line = (header?.offsetHeight ?? 68) + 32;
    let current = null;
    for (const section of sections) {
      if (section.getBoundingClientRect().top <= line) current = section;
    }
    const last = sections[sections.length - 1];
    if (current === last && last.getBoundingClientRect().bottom <= line) current = null; // below the FAQ
    setActive(current ? current.id : null);
  };

  const onScroll = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };

  function stop() {
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onScroll);
    stopCurrent = null;
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  stopCurrent = stop;
  update();
}

let stopMenu = null;

/**
 * Hamburger menu of the Hero page (tablets and phones): opens/closes the dropdown, keeps aria-expanded in sync,
 * and closes it after choosing a link, pressing Escape, tapping outside, or growing the window to desktop width.
 */
export function initLandingMenu() {
  stopMenu?.();

  const nav = document.querySelector(".lp-nav");
  const toggle = document.getElementById("lpMenuToggle");
  const menu = document.getElementById("lpMenu");
  if (!nav || !toggle || !menu) return;

  const set = (open) => {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  };
  const onToggle = () => set(!nav.classList.contains("is-open"));
  const onMenuClick = (event) => { if (event.target.closest("a")) set(false); };
  const onDocClick = (event) => { if (!nav.contains(event.target)) set(false); };
  const onKey = (event) => {
    if (event.key === "Escape" && nav.classList.contains("is-open")) { set(false); toggle.focus(); }
  };
  const onResize = () => { if (window.innerWidth > 899) set(false); };

  toggle.addEventListener("click", onToggle);
  menu.addEventListener("click", onMenuClick);
  document.addEventListener("click", onDocClick);
  document.addEventListener("keydown", onKey);
  window.addEventListener("resize", onResize);

  stopMenu = () => {
    document.removeEventListener("click", onDocClick);
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", onResize);
    stopMenu = null;
  };
}
