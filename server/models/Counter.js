import mongoose from "mongoose";

/** Auto-increment counters (user, request, notification, request-2026 …) so ids stay small whole numbers like the UI expects. */
const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false });
export const Counter = mongoose.model("Counter", counterSchema);
