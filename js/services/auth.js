/**
 * Sign-in session. Only the user's id is remembered in sessionStorage (so a reload can re-open the session);
 * the real proof of identity is the server session (PHP: a session cookie). No password is ever stored.
 */
import { api } from "./api.js";
import { SESSION_KEY } from "../config/constants.js";

const storedId = () => {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY))?.user_id ?? null;
  } catch {
    return null;
  }
};
const remember = (user) => sessionStorage.setItem(SESSION_KEY, JSON.stringify({ user_id: user.user_id }));
const forget = () => sessionStorage.removeItem(SESSION_KEY);

export const auth = {
  /** Called once at start-up: returns the signed-in user, or null. */
  async restore() {
    try {
      const user = await api.me(storedId());
      if (user) {
        remember(user);
        return user;
      }
    } catch (error) {
      console.warn("Could not restore the session.", error);
    }
    forget();
    return null;
  },

  /** Signs in with Gmail + password. Throws ApiError (message is safe to show). */
  async login(email, password) {
    const user = await api.login(email, password);
    remember(user);
    return user;
  },

  /** Forget the browser-side marker only (e.g. the server says the session has ended). */
  clear: forget,

  async logout() {
    try {
      await api.logout();
    } finally {
      forget();
    }
  },
};
