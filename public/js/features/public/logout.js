/** Sign-out confirmation. */
import { auth } from "../../services/auth.js";
import { showPublic } from "../../core/router.js";
import { stopNotificationPolling } from "../../core/shell.js";
import { stopIdleGuard } from "../shared/idle-guard.js";
import { session } from "../../core/state.js";
import { $ } from "../../utils/dom.js";
import { hideModal, modal, toast } from "../../utils/ui.js";

/** Forgets everything about the signed-in user in the browser. */
export function resetClientSession() {
  stopNotificationPolling();
  stopIdleGuard();
  session.user = null;
  session.selectedFiles = [];
  session.formBaseline = "";
  session.notifFilter = "all";
}

export function askLogout() {
  modal(
    "Sign out of WUfix?",
    "<p class='mb-0'>Are you sure you want to sign out of your account?</p>",
    "<button class='btn btn-light' data-bs-dismiss='modal'>Cancel</button><button class='btn btn-danger' id='confirmLogout'>Sign out</button>",
  );
  $("#confirmLogout").onclick = async () => {
    hideModal();
    await auth.logout().catch(() => {}); // even if the server call fails the browser session is cleared
    resetClientSession();
    showPublic("home", { mode: "replace" });
    toast("You have been signed out.", "secondary");
  };
}
