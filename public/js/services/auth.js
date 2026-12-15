/**
 * Sign-in session. The proof of identity is the HttpOnly session cookie that the Node.js server sets after a
 * correct Gmail + password; JavaScript cannot read it and no password or token is ever stored in the browser.
 */
import { api } from "./api.js";

export const auth = {
  /** Called once at start-up: returns the signed-in user (the server recognises the cookie), or null. */
  async restore() {
    try {
      return await api.me();
    } catch (error) {
      console.warn("Could not restore the session.", error);
      return null;
    }
  },

  /** Signs in with Gmail + password. Throws ApiError (message is safe to show). */
  login: (email, password) => api.login(email, password),

  changePassword: (current, next) => api.changePassword(current, next),

  /** Called when the server says the session has ended (nothing is kept in the browser, so there is nothing to clear). */
  clear() {},

  async logout() {
    await api.logout();
  },
};
