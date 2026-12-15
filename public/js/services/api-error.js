/** Error thrown by every API call. `code` is a stable machine-readable string, `message` is safe to show to people. */
export class ApiError extends Error {
  constructor(message, { status = 500, code = "error" } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
