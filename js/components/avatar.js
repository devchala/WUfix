/** Avatar markup shared by the sidebar, the top bar and the profile page. */
import { esc, initials } from "../utils/dom.js";

export const avatarMarkup = (user, extra = "") =>
  `<span class="avatar ${extra}">${
    user.profile_picture
      ? `<img src="${esc(user.profile_picture)}" alt="${esc(user.full_name)} profile photo">`
      : esc(initials(user.full_name))
  }</span>`;
