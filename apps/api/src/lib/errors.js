/**
 * Application error with machine-readable code and HTTP status.
 */
export class AppError extends Error {
  /**
   * @param {string} code
   * @param {number} httpStatus
   * @param {string} message
   * @param {Record<string, unknown>} [details]
   */
  constructor(code, httpStatus, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}
