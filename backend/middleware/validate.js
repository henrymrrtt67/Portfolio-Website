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

// ---------------------------------------------------------------------------
// Contact form
// ---------------------------------------------------------------------------

const CONTACT_LIMITS = { name: 100, email: 254, subject: 150, message: 3000 };
// Deliberately simple: one @, no spaces or characters that could break an email header
const EMAIL_PATTERN = /^[^\s@<>()[\]",;:\\]+@[^\s@<>()[\]",;:\\]+\.[^\s@<>()[\]",;:\\]{2,}$/;
// Line breaks or other control characters in a header field could inject extra headers
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/**
 * Validates { name, email, subject, message, website } and stores the trimmed values
 * on res.locals.contact. `website` is a honeypot: a field people never see, so if it's
 * filled in, a bot sent the form and res.locals.isBot is set.
 */
const contactBody = (req, res, next) => {
  const body = req.body ?? {};
  const fields = {};

  for (const key of ['name', 'email', 'subject', 'message']) {
    if (typeof body[key] !== 'string' || body[key].trim() === '') {
      return next(new HttpError(400, `Please fill in your ${key}`));
    }
    fields[key] = body[key].trim();
    if (fields[key].length > CONTACT_LIMITS[key]) {
      return next(new HttpError(400, `Your ${key} is too long (${CONTACT_LIMITS[key]} characters at most)`));
    }
  }

  if (CONTROL_CHARS.test(fields.name)) return next(new HttpError(400, 'Your name contains invalid characters'));
  if (CONTROL_CHARS.test(fields.subject)) return next(new HttpError(400, 'Your subject contains invalid characters'));
  if (!EMAIL_PATTERN.test(fields.email)) return next(new HttpError(400, 'Please enter a valid email address'));

  res.locals.isBot = typeof body.website === 'string' && body.website !== '';
  res.locals.contact = fields;
  next();
};

module.exports = { questionIdParam, answerBody, excludeQuery, contactBody, ID_PATTERN, CONTACT_LIMITS };
