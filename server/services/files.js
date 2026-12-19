/**
 * Picture storage — pictures are kept in MongoDB (collection "storedfiles"), not on the server's disk, so they survive
 * redeploys on free hosts (Render) that have no permanent disk. Pictures are only served through routes that check who may see them.
 * Type is decided by the file's CONTENT, never by its name or the browser's claim.
 */
import crypto from "node:crypto";
import path from "node:path";
import mongoose from "mongoose";
import { StoredFile } from "../models/StoredFile.js";
import { fail } from "../utils/ApiError.js";

const TYPES = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "video/mp4": ".mp4",
  "video/quicktime": ".mov",
  "video/webm": ".webm",
};

/** Returns "image/jpeg" | "image/png" | "image/webp" for real images of those formats, otherwise null (SVG, GIF … are refused). */
export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

/** Returns "video/mp4" | "video/quicktime" | "video/webm" for real videos of those formats, otherwise null. */
export function detectVideoType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) return null;
  if (buffer.subarray(4, 8).toString("latin1") === "ftyp") return buffer.subarray(8, 12).toString("latin1") === "qt  " ? "video/quicktime" : "video/mp4";
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) return "video/webm";
  return null;
}

const STORED_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|mp4|mov|webm)$/;
export const isStoredName = (name) => STORED_NAME.test(String(name));

/** Keeps only a plain, short, printable file name for display. */
export function cleanOriginalName(name, fallback = "photo") {
  const base = path.basename(String(name ?? "").replace(/\\/g, "/")).replace(/[\u0000-\u001f\u007f<>"]/g, "").trim().slice(0, 100);
  return base || fallback;
}

/** Validates one uploaded image (multer memory file), stores it in MongoDB and returns what to keep on the owning document. */
export async function saveImage(file, { label = "Image", maxBytes }) {
  const type = detectImageType(file?.buffer);
  if (!type) fail(`${label}: only JPG, PNG or WEBP images are accepted.`, 422, "bad_file");
  if (file.size > maxBytes) fail(`${label}: the image is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`, 422, "bad_file");

  const stored = `${crypto.randomUUID()}${TYPES[type]}`;
  await StoredFile.create({ _id: stored, type, size: file.size, data: file.buffer });
  return { file: stored, name: cleanOriginalName(file.originalname), type, size: file.size };
}

/** Validates one uploaded video (multer memory file), stores it in MongoDB and returns what to keep on the request. */
export async function saveVideo(file, { label = "Video", maxBytes }) {
  const type = detectVideoType(file?.buffer);
  if (!type) fail(`${label}: only MP4, MOV or WEBM videos are accepted.`, 422, "bad_file");
  if (file.size > maxBytes) fail(`${label}: the video is larger than ${Math.round(maxBytes / 1024 / 1024)} MB. Record a shorter clip (about 10 seconds).`, 422, "bad_file");

  const stored = `${crypto.randomUUID()}${TYPES[type]}`;
  await StoredFile.create({ _id: stored, type, size: file.size, data: file.buffer });
  return { file: stored, name: cleanOriginalName(file.originalname, "video"), type, size: file.size };
}

/** Reads one stored picture: { data: Buffer, type } or null when it does not exist (any more). */
export async function readStored(stored) {
  if (!isStoredName(stored)) return null;
  const doc = await StoredFile.findById(stored).select("type data");
  return doc ? { data: Buffer.from(doc.data), type: doc.type } : null;
}

/** Best-effort delete (a missing picture is not an error). */
export async function removeStored(...stored) {
  const names = stored.filter((name) => name && isStoredName(name));
  if (!names.length) return;
  await StoredFile.deleteMany({ _id: mongoose.trusted({ $in: names }) }).catch((error) => console.error("[files] could not delete pictures:", error));
}
