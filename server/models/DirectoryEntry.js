import mongoose from "mongoose";

/** The approved student directory imported from CSV (ID, names, department, year). */
const directorySchema = new mongoose.Schema(
  {
    student_id: { type: String, required: true, unique: true },
    first_name: { type: String, required: true },
    middle_name: { type: String, required: true },
    last_name: { type: String, required: true },
    department: { type: String, required: true },
    year: { type: Number, required: true, min: 1, max: 6 },
    imported_by: Number,
  },
  { timestamps: { createdAt: false, updatedAt: "imported_at" }, versionKey: false },
);

export const DirectoryEntry = mongoose.model("DirectoryEntry", directorySchema);
