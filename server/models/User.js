import mongoose from "mongoose";
import { ACCOUNT_STATUSES, ROLES } from "../config/constants.js";

// A field called "type" must be declared as { type: { type: String } }, otherwise Mongoose reads it as the field's own type.
const photoSchema = new mongoose.Schema({ file: String, type: { type: String }, size: Number, updated_at: Date }, { _id: false });

const userSchema = new mongoose.Schema(
  {
    user_id: { type: Number, required: true, unique: true },
    role: { type: String, enum: ROLES, required: true, index: true },
    full_name: { type: String, required: true, trim: true },
    first_name: String,
    middle_name: String,
    last_name: String,
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash: { type: String, required: true, select: false },
    account_status: { type: String, enum: ACCOUNT_STATUSES, default: "Pending", index: true },
    rejection_reason: String,
    student_id: String,
    department: String,
    year_of_study: Number,
    profile_photo: { type: photoSchema, default: undefined },
    created_by: Number,
    reviewed_by: Number,
    reviewed_at: Date,
  },
  { timestamps: { createdAt: "created_at", updatedAt: false }, versionKey: false },
);

// Student IDs are unique, but only among accounts that have one (staff/technicians have none).
userSchema.index({ student_id: 1 }, { unique: true, partialFilterExpression: { student_id: { $type: "string" } } });

/** The only shape of a user that ever leaves the server (never the password hash, never file names). */
userSchema.methods.toPublic = function toPublic() {
  const photo = this.profile_photo?.file;
  return {
    user_id: this.user_id,
    full_name: this.full_name,
    first_name: this.first_name ?? null,
    middle_name: this.middle_name ?? null,
    last_name: this.last_name ?? null,
    email: this.email,
    role: this.role,
    account_status: this.account_status,
    rejection_reason: this.rejection_reason ?? null,
    student_id: this.student_id ?? null,
    department: this.department ?? null,
    year_of_study: this.year_of_study ?? null,
    profile_picture: photo ? `/api/users/${this.user_id}/photo?v=${this.profile_photo.updated_at?.getTime() ?? 0}` : null,
    created_at: this.created_at,
  };
};

export const User = mongoose.model("User", userSchema);
