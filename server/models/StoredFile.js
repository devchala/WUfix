import mongoose from "mongoose";

/**
 * One uploaded picture (profile photo, report photo, completion photo), stored INSIDE MongoDB.
 * Free hosts such as Render have no permanent disk, so pictures must live in the database.
 * `_id` is the random file name that Request / User documents already keep in their `file` field.
 * A picture of a request is deleted again once the request is closed and the reporter has sent feedback (see services/photos.js).
 */
const storedFileSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    type: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
    created_at: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

export const StoredFile = mongoose.model("StoredFile", storedFileSchema);
