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
