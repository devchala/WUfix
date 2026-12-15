import { readStored } from "../services/files.js";
import { ApiError } from "./ApiError.js";

/** Sends a stored picture with headers that stop browsers from treating it as anything but an image. */
export async function sendStoredImage(res, stored) {
  const picture = await readStored(stored);
  if (!picture) throw new ApiError("The photo is not available.", { status: 404, code: "not_found" });
  res.set({
    "Content-Type": picture.type,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cache-Control": "private, max-age=300",
  });
  res.send(picture.data);
}
