const http = require('node:http');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');

/**
 * Secure HTTP response headers (no-sniff, frame-ancestors, HSTS, etc.).
 * This is a JSON-only API, so lock the CSP down completely.
 */
const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
  },
});

/** Per-IP request limit for the whole API. */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});

/** JSON 404 for any route that doesn't exist. */
const notFound = (req, res) => {
  res.status(404).json({ success: false, message: 'Not found' });
};

/**
 * Centralised error handler (register last). Only messages from errors marked
 * `expose` (our HttpError, or 4xx errors from body-parser) reach the client;
 * everything else gets a generic message so internals never leak.
 */
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  const status = Number.isInteger(err.statusCode) && err.statusCode >= 400 ? err.statusCode : 500;

  if (status >= 500) console.error(err);

  let message = http.STATUS_CODES[status] || 'Error';
  if (err.type === 'entity.parse.failed') message = 'Malformed JSON body';
  else if (err.type === 'entity.too.large') message = 'Request body too large';
  else if (err.expose && status < 500) message = err.message;

  res.status(status).json({ success: false, message });
};

module.exports = { securityHeaders, apiLimiter, notFound, errorHandler };
