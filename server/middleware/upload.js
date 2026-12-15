import multer from "multer";
import { LIMITS } from "../config/constants.js";

const make = (maxBytes, maxFiles) =>
  multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files: maxFiles, fields: 30, parts: 40 } });

/** POST /requests — up to 5 reporter photos in the "images" field. */
export const requestPhotos = make(LIMITS.maxImageBytes, LIMITS.maxImages).array("images", LIMITS.maxImages);
/** POST /requests/:id/resolution — one completion photo in "resolution_proof". */
export const proofPhoto = make(LIMITS.maxImageBytes, 1).single("resolution_proof");
/** POST /users/photo — profile picture in "photo". */
export const profilePhoto = make(LIMITS.maxProfilePhotoBytes, 1).single("photo");

/** Plain-language messages for upload-limit errors. */
export function uploadErrorMessage(error) {
  switch (error.code) {
    case "LIMIT_FILE_SIZE": return "The file is too large (limits: 5 MB per photo or spreadsheet, 3 MB per profile photo).";
    case "LIMIT_FILE_COUNT":
    case "LIMIT_UNEXPECTED_FILE": return `You can attach up to ${LIMITS.maxImages} images.`;
    default: return "The upload could not be read. Please try again.";
  }
}

/** POST /directory/parse — one Excel workbook (max 5 MB) in the "file" field. */
export const spreadsheetFile = make(5 * 1024 * 1024, 1).single("file");
