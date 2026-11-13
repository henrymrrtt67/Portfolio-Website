/**
 * Error with an HTTP status code. Its message is safe to show to clients
 * (`expose: true`); any other error gets a generic message instead.
 */
class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.expose = true;
  }
}

module.exports = HttpError;
