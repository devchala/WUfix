/**
 * Handlers for elements marked data-action="...".
 * Each receives (id, element). To add a button action, add a key here.
 */
import { deleteUser, resetTechnicianPassword, toggleUser } from "../features/admin/accounts.js";
import { approveUser, rejectUser } from "../features/admin/registrations.js";
import {
  markAllNotificationsRead, markNotificationRead, openNotification, setNotificationFilter,
} from "../features/notifications/notifications.js";
import { exportReports } from "../features/requests/export-csv.js";
import { askLogout } from "../features/public/logout.js";
import { deleteDraft, guardUnsaved, saveCurrentDraft } from "../features/requests/draft.js";
import { assignRequest, closeRequest, escalateRequest, mergeRequest, openFeedback, rejectRequest, supportRequest, technicianUpdate, viewImage } from "../features/requests/request-actions.js";
import { render, showRequestDetail } from "./router.js";

export const actions = {
  logout: () => guardUnsaved(askLogout),
  "new-request": () => render("new-request"),
  "resume-draft": () => render("new-request"),
  "save-draft": () => saveCurrentDraft(),
  "delete-draft": (_id, el) => deleteDraft(el.dataset.after, render),
  "request-detail": (id) => showRequestDetail(id),
  "approve-user": approveUser,
  "reject-user": rejectUser,
  "assign-request": assignRequest,
  "close-request": closeRequest,
  "export-reports": exportReports,
  "reject-request": rejectRequest,
  "escalate-request": escalateRequest,
  "merge-request": mergeRequest,
  "support-request": supportRequest,
  "tech-update": technicianUpdate,
  feedback: openFeedback,
  "view-image": viewImage,
  "read-notification": markNotificationRead,
  "read-all-notifications": markAllNotificationsRead,
  "open-notification": openNotification,
  "notification-filter": setNotificationFilter,
  "toggle-user": toggleUser,
  "reset-password": resetTechnicianPassword,
  "delete-user": deleteUser,
  "clear-filters": () => render("requests"),
};
