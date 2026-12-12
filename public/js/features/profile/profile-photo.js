/** Profile photo update (the only editable profile field). */
import { LIMITS, isAllowedImage } from "../../config/constants.js";
import { api } from "../../services/api.js";
import { session } from "../../core/state.js";
import { $, $$, esc } from "../../utils/dom.js";
import { toast } from "../../utils/ui.js";

export function wireProfilePhoto() {
  $("#profilePhoto")?.addEventListener("change", updateProfilePhoto);
}

async function updateProfilePhoto(event) {
  const input = event.target;
  const file = input.files?.[0];
  if (!file) return;
  if (!isAllowedImage(file) || file.size > LIMITS.maxProfilePhotoBytes) {
    input.value = "";
    return toast("Choose a JPG, PNG or WEBP image smaller than 3 MB.", "danger");
  }
  try {
    const updated = await api.updateProfilePhoto(file); // saved on the server, so it survives a reload
    session.user = { ...session.user, profile_picture: updated.profile_picture };
    $$(".profile-avatar, .sidebar .avatar, .topbar .avatar").forEach((el) => {
      el.innerHTML = `<img src="${esc(updated.profile_picture)}" alt="Profile photo">`;
    });
    toast("Profile picture updated.");
  } catch (error) {
    toast(error?.message || "The picture could not be saved.", "danger");
  }
}
