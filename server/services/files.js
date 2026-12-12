/**
 * Photo storage. Files live OUTSIDE public/ under random names and are only served through
 * routes that check who may see them. Type is decided by the file's CONTENT, never by its name or the browser's claim.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";
import { fail } from "../utils/ApiError.js";

const TYPES = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

/** Returns "image/jpeg" | "image/png" | "image/webp" for real images of those formats, otherwise null (SVG, GIF … are refused). */
export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

const STORED_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;
export const isStoredName = (name) => STORED_NAME.test(String(name));
export const absolutePath = (stored) => path.join(env.uploadDir, stored);

/** Keeps only a plain, short, printable file name for display. */
export function cleanOriginalName(name, fallback = "photo") {
  const base = path.basename(String(name ?? "").replace(/\\/g, "/")).replace(/[\u0000-\u001f\u007f<>"]/g, "").trim().slice(0, 100);
  return base || fallback;
}

/** Validates one uploaded image (multer memory file) and returns what to store in the database after saving it. */
export async function saveImage(file, { label = "Image", maxBytes }) {
  const type = detectImageType(file?.buffer);
  if (!type) fail(`${label}: only JPG, PNG or WEBP images are accepted.`, 422, "bad_file");
  if (file.size > maxBytes) fail(`${label}: the image is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`, 422, "bad_file");

  await fs.mkdir(env.uploadDir, { recursive: true });
  const stored = `${crypto.randomUUID()}${TYPES[type]}`;
  await fs.writeFile(absolutePath(stored), file.buffer, { flag: "wx", mode: 0o640 });
  return { file: stored, name: cleanOriginalName(file.originalname), type, size: file.size };
}

/** Best-effort delete (a missing file is not an error). */
export async function removeStored(...stored) {
  await Promise.all(
    stored.filter((name) => name && isStoredName(name)).map((name) => fs.rm(absolutePath(name), { force: true }).catch(() => {})),
  );
}
