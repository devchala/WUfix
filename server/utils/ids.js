import { Counter } from "../models/Counter.js";
import { fail } from "./ApiError.js";

/** Atomically reserves `count` numbers of a named sequence and returns the LAST one. */
export async function nextSeq(name, count = 1) {
  const doc = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: count } }, { upsert: true, new: true });
  return doc.seq;
}

/** Route parameter → positive integer id, or a 404 (never reaches the database as anything else). */
export function idParam(value, message = "Not found.") {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || !/^\d+$/.test(String(value))) fail(message, 404, "not_found");
  return n;
}
