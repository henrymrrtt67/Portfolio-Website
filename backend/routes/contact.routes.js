const express = require('express');
const { rateLimit } = require('express-rate-limit');
const controller = require('../controllers/contact.controller');
const validate = require('../middleware/validate');
const { requireSameSiteScript } = require('../middleware/security');

const router = express.Router();

/** Each visitor can send a few messages, not flood the inbox. */
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'You’ve sent a few messages already. Please try again later.' },
});

// Only valid submissions count towards the limit, so a typo doesn't lock anyone out.
// Invalid ones send nothing, and the general API limit still applies to them.
router.post('/', requireSameSiteScript, validate.contactBody, contactLimiter, controller.sendMessage);

module.exports = router;
