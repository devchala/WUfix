import mongoose from "mongoose";
import { PRIORITIES, REQUEST_STATUSES } from "../config/constants.js";

const fileSchema = new mongoose.Schema({ file: String, name: String, type: { type: String }, size: Number }, { _id: false });
const historySchema = new mongoose.Schema(
  { status: String, note: String, actor: String, at: { type: Date, default: Date.now } },
  { _id: false },
);

const requestSchema = new mongoose.Schema(
  {
    request_id: { type: Number, required: true, unique: true },
    request_reference: { type: String, required: true, unique: true },
    reporter_id: { type: Number, required: true },
    reporter: { type: String, required: true },
    category: { type: String, required: true },
    location: { type: String, required: true },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    description: { type: String, required: true },
    priority: { type: String, enum: PRIORITIES, required: true },
    status: { type: String, enum: REQUEST_STATUSES, default: "Submitted", index: true },
    technician_id: { type: Number, default: null },
    technician: { type: String, default: null },
    images: { type: [fileSchema], default: [] },
    resolution_notes: String,
    video: { type: fileSchema, default: undefined }, // optional short video from the reporter
    resolution_proof: { type: fileSchema, default: undefined },
    resolution_video: { type: fileSchema, default: undefined }, // optional video of the completed work
    // Other students who reported the SAME problem at the SAME place follow this request instead of opening a new one.
    supporters: { type: [new mongoose.Schema({ user_id: Number, name: String, at: { type: Date, default: Date.now } }, { _id: false })], default: [] },
    duplicate_of: { type: Number, default: null },
    duplicate_of_reference: { type: String, default: null },
    photos_removed_at: Date, // set when the pictures were deleted after feedback + closing
    history: { type: [historySchema], default: [] },
  },
  { timestamps: { createdAt: "created_at", updatedAt: "updated_at" }, versionKey: false },
);
// "My requests" / "assigned to me" lists are always sorted by last update: the sort is served straight from these indexes.
requestSchema.index({ reporter_id: 1, updated_at: -1 });
requestSchema.index({ technician_id: 1, updated_at: -1 });
requestSchema.index({ updated_at: -1 });
requestSchema.index({ category: 1, location: 1, status: 1 }); // "similar open reports" lookups
requestSchema.index({ "supporters.user_id": 1 });

export const Request = mongoose.model("Request", requestSchema);
