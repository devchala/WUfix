/** Error with an HTTP status and a stable machine code. `message` is always safe to show to people. */
export class ApiError extends Error {
  constructor(message, { status = 400, code = "invalid" } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** Throws an ApiError (mirrors the UI contract: { error: { code, message } }). */
export const fail = (message, status = 400, code = "invalid") => {
  throw new ApiError(message, { status, code });
};
