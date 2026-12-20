import { readStored } from "../services/files.js";
import { ApiError } from "./ApiError.js";

/**
 * Sends a stored picture or video with headers that stop browsers from treating it as anything but media.
 * Videos need HTTP Range support (seeking, and Safari/iPhone refuse to play without it), so a Range request is answered with 206.
 */
export async function sendStoredImage(res, stored, req = null) {
  const media = await readStored(stored);
  if (!media) throw new ApiError("The file is not available.", { status: 404, code: "not_found" });
  res.set({
    "Content-Type": media.type,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cache-Control": "private, max-age=300",
    "Accept-Ranges": "bytes",
  });
  const total = media.data.length;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req?.headers?.range ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] === "" ? total - Number(range[2]) : Number(range[1]);
    let end = range[1] === "" || range[2] === "" ? total - 1 : Math.min(Number(range[2]), total - 1);
    start = Math.max(0, start);
    if (!(start <= end && start < total)) {
      res.set("Content-Range", `bytes */${total}`);
      return res.status(416).end();
    }
    res.status(206).set({ "Content-Range": `bytes ${start}-${end}/${total}`, "Content-Length": String(end - start + 1) });
    return res.end(media.data.subarray(start, end + 1));
  }
  res.send(media.data);
}
