const HttpError = require('../utils/http-error');

/** Question and answer ids: short, letters/digits/dash/underscore only. */
const ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;
const MAX_EXCLUDE = 100;

const isValidId = (value) => typeof value === 'string' && ID_PATTERN.test(value);

/** Validates `:id` in the URL. */
const questionIdParam = (req, res, next) => {
  if (!isValidId(req.params.id)) return next(new HttpError(400, 'Invalid question id'));
  next();
};

/** Validates the answer body: { answerId: string }. */
const answerBody = (req, res, next) => {
  const answerId = req.body?.answerId;
  if (answerId === undefined) return next(new HttpError(400, 'answerId is required'));
  if (!isValidId(answerId)) return next(new HttpError(400, 'Invalid answerId'));
  next();
};

/**
 * Validates `?exclude=q1,q2` and stores the parsed ids on res.locals.excludeIds.
 * Rejects repeated params (?exclude=a&exclude=b), bad ids and oversized lists.
 */
const excludeQuery = (req, res, next) => {
  const raw = req.query.exclude;

  if (raw === undefined || raw === '') {
    res.locals.excludeIds = [];
    return next();
  }
  if (typeof raw !== 'string') return next(new HttpError(400, 'exclude must be a single comma-separated list'));

  const ids = raw.split(',').map((id) => id.trim()).filter(Boolean);
  if (ids.length > MAX_EXCLUDE) return next(new HttpError(400, `exclude may contain at most ${MAX_EXCLUDE} ids`));
  if (!ids.every(isValidId)) return next(new HttpError(400, 'exclude contains an invalid id'));

  res.locals.excludeIds = ids;
  next();
};

module.exports = { questionIdParam, answerBody, excludeQuery, ID_PATTERN };
