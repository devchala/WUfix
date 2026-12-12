import mongoose from "mongoose";

const feedbackSchema = new mongoose.Schema(
  {
    request_id: { type: Number, required: true },
    user_id: { type: Number, required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    comment: { type: String, default: "" },
  },
  { timestamps: { createdAt: "submitted_at", updatedAt: false }, versionKey: false },
);
feedbackSchema.index({ request_id: 1, user_id: 1 }, { unique: true }); // one feedback per person per request

export const Feedback = mongoose.model("Feedback", feedbackSchema);
