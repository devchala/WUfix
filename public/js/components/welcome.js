/** Dashboard greeting: "Welcome, <first name>" on a branded banner. */
import { esc } from "../utils/dom.js";

/** First name from the account (registration stores it); falls back to the first word of the full name. */
export const firstNameOf = (user) =>
  String(user.first_name || user.full_name || "").trim().split(/\s+/)[0] || "there";

const today = () =>
  new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export const welcomeBanner = (user, roleLabel, intro, action = "") => `
  <section class="welcome-banner" aria-labelledby="welcomeTitle">
    <div class="welcome-text">
      <span class="welcome-chip"><i class="bi bi-stars"></i>${esc(roleLabel)}</span>
      <h1 id="welcomeTitle">Welcome, <span class="welcome-name">${esc(firstNameOf(user))}</span><span class="welcome-wave" aria-hidden="true">👋</span></h1>
      ${intro ? `<p class="welcome-sub">${esc(intro)}</p>` : ""}
      <p class="welcome-date"><i class="bi bi-calendar3"></i>${esc(today())}</p>
    </div>
    ${action ? `<div class="welcome-action">${action}</div>` : ""}
  </section>`;
