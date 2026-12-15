/**
 * Bulk student import (CSV or Excel rows).
 *  - EVERY row is added to the student directory.
 *  - A row that has a Gmail address ALSO becomes a real student account, exactly like a self-registered student that an
 *    administrator approved: role Student, status Approved, same fields, can sign in straight away.
 *  - No Password column / empty cell → a strong temporary password is generated and returned ONCE for the administrator to hand out.
 * Everything is done in a handful of database round-trips (one lookup, one id reservation, one insert) and passwords are hashed
 * four at a time on the thread pool, so a few hundred students import in seconds without freezing the server.
 */
import mongoose from "mongoose";
import { DirectoryEntry, User } from "../models/index.js";
import { fail } from "../utils/ApiError.js";
import { nextSeq } from "../utils/ids.js";
import {
  PASSWORD_MESSAGE, isGmail, isStrongPassword, isValidPersonName, isValidStudentId, normalizeEmail, normalizeName, normalizeStudentId, text,
} from "../utils/validators.js";
import { generatePassword, hashPassword, mapLimit } from "./passwords.js";

const HASH_CONCURRENCY = 4;

/** Validates every row up front (all-or-nothing, so a bad file never half-imports). */
export function normalizeRows(rows) {
  const byId = new Map(); // a repeated ID in the same file: the last row wins
  rows.forEach((row, index) => {
    const line = index + 1;
    const at = (message) => fail(`Row ${line}: ${message}`, 422);
    const entry = {
      line,
      student_id: normalizeStudentId(row?.ID),
      first_name: normalizeName(text(row?.["First Name"], 80)), middle_name: normalizeName(text(row?.["Middle Name"], 80)),
      last_name: normalizeName(text(row?.["Last Name"], 80)),
      department: text(row?.Department, 100), year: Number(text(row?.Year, 3)),
      email: normalizeEmail(text(row?.Email, 200)), password: typeof row?.Password === "string" ? row.Password.trim() : "",
    };
    if (!isValidStudentId(entry.student_id)) at("the ID must be WU followed by exactly 7 digits.");
    if (!entry.first_name || !entry.middle_name || !entry.last_name || !entry.department) at("a required value is missing.");
    if (!Number.isInteger(entry.year) || entry.year < 1 || entry.year > 6) at("the year must be 1 to 6.");
    if (entry.email) {
      if (!isGmail(entry.email)) at("the Gmail address must end in @gmail.com.");
      if (![entry.first_name, entry.middle_name, entry.last_name].every(isValidPersonName)) at("names for sign-in accounts may contain letters only.");
    }
    if (entry.password) {
      if (!entry.email) at("a password needs a Gmail address.");
      if (!isStrongPassword(entry.password)) at(PASSWORD_MESSAGE);
    }
    byId.set(entry.student_id, entry);
  });
  return [...byId.values()];
}

/** Saves the directory and creates the accounts. Returns the summary shown to the administrator. */
export async function importStudents(rows, adminId) {
  const entries = normalizeRows(rows);

  await DirectoryEntry.bulkWrite(
    entries.map((e) => ({
      updateOne: {
        filter: { student_id: e.student_id },
        update: { $set: { student_id: e.student_id, first_name: e.first_name, middle_name: e.middle_name, last_name: e.last_name, department: e.department, year: e.year, imported_by: adminId } },
        upsert: true,
      },
    })),
  );

  const withAccount = entries.filter((e) => e.email);
  const skipped = [];
  const credentials = [];
  let created = 0;

  if (withAccount.length) {
    const taken = await User.find({
      $or: [
        { email: mongoose.trusted({ $in: withAccount.map((e) => e.email) }) },
        { student_id: mongoose.trusted({ $in: withAccount.map((e) => e.student_id) }) },
      ],
    }).select("email student_id").lean();
    const takenEmails = new Set(taken.map((u) => u.email));
    const takenIds = new Set(taken.map((u) => u.student_id).filter(Boolean));

    const seenEmails = new Set();
    const toCreate = [];
    for (const e of withAccount) {
      const skip = (reason) => skipped.push({ line: e.line, student_id: e.student_id, email: e.email, reason });
      if (takenIds.has(e.student_id)) skip("This student ID already has an account.");
      else if (takenEmails.has(e.email)) skip("This Gmail address is already used by another account.");
      else if (seenEmails.has(e.email)) skip("This Gmail address appears more than once in the file.");
      else { seenEmails.add(e.email); toCreate.push(e); }
    }

    if (toCreate.length) {
      const last = await nextSeq("user", toCreate.length); // one round-trip for all the ids
      const now = new Date();
      const docs = await mapLimit(toCreate, HASH_CONCURRENCY, async (e, i) => {
        const generated = !e.password;
        const password = generated ? generatePassword() : e.password;
        return {
          generated, password,
          doc: {
            user_id: last - toCreate.length + 1 + i, role: "Student", account_status: "Approved",
            first_name: e.first_name, middle_name: e.middle_name, last_name: e.last_name,
            full_name: [e.first_name, e.middle_name, e.last_name].join(" "),
            email: e.email, student_id: e.student_id, department: e.department, year_of_study: e.year,
            password_hash: await hashPassword(password, { generated }), must_change_password: true, created_by: adminId, reviewed_by: adminId, reviewed_at: now,
          },
        };
      });

      try {
        await User.insertMany(docs.map((d) => d.doc), { ordered: false });
      } catch (error) {
        if (error?.code !== 11000 && !error?.writeErrors) throw error; // only "someone registered the same Gmail a moment ago" is tolerated
      }
      const saved = new Set((await User.find({ user_id: mongoose.trusted({ $in: docs.map((d) => d.doc.user_id) }) }).select("user_id").lean()).map((u) => u.user_id));

      docs.forEach(({ doc, generated, password }, i) => {
        const e = toCreate[i];
        if (!saved.has(doc.user_id)) {
          skipped.push({ line: e.line, student_id: e.student_id, email: e.email, reason: "The account could not be created (it was registered at the same moment)." });
          return;
        }
        created += 1;
        if (generated) credentials.push({ student_id: doc.student_id, name: doc.full_name, email: doc.email, password });
      });
    }
  }

  skipped.sort((a, b) => a.line - b.line);
  return { imported: entries.length, created, directory_only: entries.length - withAccount.length, skipped, credentials };
}
