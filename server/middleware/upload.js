import multer from "multer";
import { LIMITS } from "../config/constants.js";

const make = (maxBytes, maxFiles) =>
  multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files: maxFiles, fields: 30, parts: 40 } });

/** POST /requests — up to 5 reporter photos in "images" and one short video in "video" (sizes are checked per type by files.js). */
export const requestPhotos = make(LIMITS.maxVideoBytes, LIMITS.maxImages + 1).fields([{ name: "images", maxCount: LIMITS.maxImages }, { name: "video", maxCount: 1 }]);
/** POST /requests/:id/resolution — a completion photo in "resolution_proof" and/or a video in "resolution_video". */
export const proofPhoto = make(LIMITS.maxVideoBytes, 2).fields([{ name: "resolution_proof", maxCount: 1 }, { name: "resolution_video", maxCount: 1 }]);
/** POST /users/photo — profile picture in "photo". */
export const profilePhoto = make(LIMITS.maxProfilePhotoBytes, 1).single("photo");

/** Plain-language messages for upload-limit errors. */
export function uploadErrorMessage(error) {
  switch (error.code) {
    case "LIMIT_FILE_SIZE": return "The file is too large (limits: 5 MB per photo or spreadsheet, 12 MB per video, 3 MB per profile photo).";
    case "LIMIT_FILE_COUNT":
    case "LIMIT_UNEXPECTED_FILE": return `You can attach up to ${LIMITS.maxImages} images.`;
    default: return "The upload could not be read. Please try again.";
  }
}

/** POST /directory/parse — one Excel workbook (max 5 MB) in the "file" field. */
export const spreadsheetFile = make(5 * 1024 * 1024, 1).single("file");
