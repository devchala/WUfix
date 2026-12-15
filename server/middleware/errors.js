import multer from "multer";
import { ApiError } from "../utils/ApiError.js";
import { uploadErrorMessage } from "./upload.js";
import { env } from "../config/env.js";

const body = (code, message) => ({ error: { code, message } });

export function notFoundApi(_req, _res, next) {
  next(new ApiError("This API address does not exist.", { status: 404, code: "not_found" }));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, _next) {
  if (res.headersSent) return;

  if (error instanceof ApiError) return res.status(error.status).json(body(error.code, error.message));
  if (error instanceof multer.MulterError) return res.status(422).json(body("bad_file", uploadErrorMessage(error)));
  if (error?.type === "entity.parse.failed") return res.status(400).json(body("bad_json", "The request could not be read."));
  if (error?.type === "entity.too.large") return res.status(413).json(body("too_large", "The request is too large."));
  if (error?.code === 11000) return res.status(409).json(body("duplicate", "That record already exists."));
  if (error?.name === "ValidationError" || error?.name === "CastError") return res.status(422).json(body("invalid", "Some of the details are not valid."));

  if (!env.isTest) console.error(`[error] ${req.method} ${req.originalUrl}`, error);
  res.status(500).json(body("server_error", "Something went wrong on the server. Please try again."));
}
