import mongoose from "mongoose";

/** One unsent request per reporter. Photos are never stored in drafts. */
const draftSchema = new mongoose.Schema(
  {
    user_id: { type: Number, required: true, unique: true },
    category: { type: String, default: "" },
    location: { type: String, default: "" },
    priority: { type: String, default: "" },
    description: { type: String, default: "" },
    latitude: { type: String, default: "" },
    longitude: { type: String, default: "" },
    image_count: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: false, updatedAt: "saved_at" }, versionKey: false },
);

export const Draft = mongoose.model("Draft", draftSchema);
