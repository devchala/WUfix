import mongoose from "mongoose";
import { NOTIFICATION_TYPES } from "../config/constants.js";

const notificationSchema = new mongoose.Schema(
  {
    notification_id: { type: Number, required: true, unique: true },
    recipient_id: { type: Number, required: true },
    request_id: { type: Number, default: null },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    message: { type: String, required: true },
    is_read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: "created_at", updatedAt: false }, versionKey: false },
);
notificationSchema.index({ recipient_id: 1, is_read: 1, created_at: -1 });

export const Notification = mongoose.model("Notification", notificationSchema);
