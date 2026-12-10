/** The single mutable session object shared across modules. */
export const session = {
  user: null,             // signed-in user, or null (filled by auth.restore() / auth.login())
  page: "home",           // current page key ("home" | "login" | "register" | workspace page)
  selectedFiles: [],      // images attached to the request form
  formBaseline: "",       // snapshot of the request form used to detect unsaved changes
  notifFilter: "all",     // notifications page tab: "all" | "unread"
};
