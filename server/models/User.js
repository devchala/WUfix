import mongoose from "mongoose";
import { ACCOUNT_STATUSES, OFFICER_ROLE, ROLES } from "../config/constants.js";

// A field called "type" must be declared as { type: { type: String } }, otherwise Mongoose reads it as the field's own type.
const photoSchema = new mongoose.Schema({ file: String, type: { type: String }, size: Number, updated_at: Date }, { _id: false });

const userSchema = new mongoose.Schema(
  {
    user_id: { type: Number, required: true, unique: true },
    role: { type: String, enum: ROLES, required: true },
    full_name: { type: String, required: true, trim: true },
    first_name: String,
    middle_name: String,
    last_name: String,
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password_hash: { type: String, required: true, select: false },
    account_status: { type: String, enum: ACCOUNT_STATUSES, default: "Pending" },
    rejection_reason: String,
    student_id: String,
    department: String,
    year_of_study: Number,
    profile_photo: { type: photoSchema, default: undefined },
    must_change_password: { type: Boolean, default: false }, // true while the password was chosen by an administrator
    password_changed_at: Date,
    created_by: Number,
    reviewed_by: Number,
    reviewed_at: Date,
  },
  { timestamps: { createdAt: "created_at", updatedAt: false }, versionKey: false },
);

// Admin lists filter by role (sorted by id) or by status (counts, pending list): these two indexes serve all of them.
userSchema.index({ role: 1, user_id: 1 });
userSchema.index({ account_status: 1, role: 1 });
// There can only ever be ONE Student Services Officer account.
userSchema.index({ role: 1 }, { unique: true, partialFilterExpression: { role: OFFICER_ROLE }, name: "single_officer" });

// Student IDs are unique, but only among accounts that have one (staff/technicians have none).
userSchema.index({ student_id: 1 }, { unique: true, partialFilterExpression: { student_id: { $type: "string" } } });

/**
 * The only shape of a user that ever leaves the server (never the password hash, never file names).
 * Works on Mongoose documents and on lean (plain) objects, so large lists can skip document hydration.
 */
export function toPublicUser(u) {
  const photo = u.profile_photo?.file;
  return {
    user_id: u.user_id,
    full_name: u.full_name,
    first_name: u.first_name ?? null,
    middle_name: u.middle_name ?? null,
    last_name: u.last_name ?? null,
    email: u.email,
    role: u.role,
    account_status: u.account_status,
    rejection_reason: u.rejection_reason ?? null,
    must_change_password: !!u.must_change_password,
    student_id: u.student_id ?? null,
    department: u.department ?? null,
    year_of_study: u.year_of_study ?? null,
    profile_picture: photo ? `/api/users/${u.user_id}/photo?v=${u.profile_photo.updated_at?.getTime() ?? 0}` : null,
    created_at: u.created_at,
  };
}
userSchema.methods.toPublic = function toPublic() {
  return toPublicUser(this);
};

export const User = mongoose.model("User", userSchema);
