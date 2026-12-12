import { absolutePath } from "../services/files.js";
import { ApiError } from "./ApiError.js";

/** Streams a stored photo with headers that stop browsers from treating it as anything but an image. */
export function sendStoredImage(res, stored, type) {
  res.set({
    "Content-Type": type,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cache-Control": "private, max-age=300",
  });
  return new Promise((resolve, reject) => {
    res.sendFile(absolutePath(stored), { dotfiles: "deny" }, (error) => {
      if (error && !res.headersSent) return reject(new ApiError("The photo is not available.", { status: 404, code: "not_found" }));
      resolve();
    });
  });
}
