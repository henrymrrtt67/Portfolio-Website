const express = require('express');
const { rateLimit } = require('express-rate-limit');
const controller = require('../controllers/ci.controller');
const HttpError = require('../utils/http-error');

const router = express.Router();

/** Starting builds is limited much more tightly than the rest of the API. */
const runLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});

/**
 * Requires the X-Requested-With header that the site's own script sends. Browsers
 * won't send a custom header to another site without permission (CORS), so other
 * websites can't make visitors' browsers start builds.
 */
const requireSameSiteScript = (req, _res, next) => {
  if (req.get('X-Requested-With') !== 'portfolio') {
    return next(new HttpError(403, 'Forbidden'));
  }
  next();
};

const projectParam = (req, _res, next) => {
  if (!/^[a-z0-9-]{1,32}$/.test(req.params.project)) {
    return next(new HttpError(400, 'Invalid project'));
  }
  next();
};

router.get('/', controller.getStatuses);
router.post('/:project/run', runLimiter, requireSameSiteScript, projectParam, controller.startRun);

module.exports = router;
