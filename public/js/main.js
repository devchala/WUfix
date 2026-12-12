/** Application entry point. */
import { initEvents } from "./core/events.js";
import { initRouter, renderInitial } from "./core/router.js";
import { session } from "./core/state.js";
import { initNotifications } from "./features/notifications/notifications.js";
import { initUnsavedWarning } from "./features/requests/draft.js";
import { auth } from "./services/auth.js";

initEvents();
initRouter();
initUnsavedWarning();
initNotifications();
session.user = await auth.restore(); // re-open a previous sign-in, if the server still knows it
renderInitial();
