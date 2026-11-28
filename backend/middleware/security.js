const http = require('node:http');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const HttpError = require('../utils/http-error');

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

/**
 * Lets the listed sites (e.g. the GitHub Pages copy of the portfolio) call this API
 * from the browser. Any other site gets no CORS headers, so browsers block it.
 * `origins` is a comma-separated list like "https://henrymrrtt67.github.io".
 */
const createCors = (origins = '') => {
  const allowed = new Set(origins.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean));

  return (req, res, next) => {
    res.vary('Origin');
    const origin = req.get('Origin');
    if (origin && allowed.has(origin)) {
      res.set({
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST',
        'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With',
        'Access-Control-Expose-Headers': 'Retry-After',
        'Access-Control-Max-Age': '600',
      });
    }
    // Preflight: answer here; the browser decides from the headers above
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  };
};

const cors = createCors(process.env.CORS_ORIGINS);

/**
 * For routes that do something on a visitor's behalf (start a build, send an email).
 * Requires the X-Requested-With header the site's own scripts send. Browsers won't
 * send a custom header to another site unless CORS allows that site (see createCors),
 * so other websites can't make visitors' browsers call these routes.
 */
const requireSameSiteScript = (req, _res, next) => {
  if (req.get('X-Requested-With') !== 'portfolio') return next(new HttpError(403, 'Forbidden'));
  next();
};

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

module.exports = { securityHeaders, apiLimiter, cors, createCors, requireSameSiteScript, notFound, errorHandler };
