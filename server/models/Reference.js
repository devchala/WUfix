import mongoose from "mongoose";
import { DEFAULT_REFERENCE_DATA } from "../config/constants.js";

/** Lists shown in forms: key = departments | categories | locations. Edit them directly in MongoDB. */
const referenceSchema = new mongoose.Schema({ key: { type: String, required: true, unique: true }, values: [String] }, { versionKey: false });
export const Reference = mongoose.model("Reference", referenceSchema);

/** Creates any missing list with its defaults (never overwrites lists you have edited). */
export async function ensureReferenceData() {
  await Promise.all(
    Object.entries(DEFAULT_REFERENCE_DATA).map(([key, values]) =>
      Reference.updateOne({ key }, { $setOnInsert: { key, values } }, { upsert: true }),
    ),
  );
}
