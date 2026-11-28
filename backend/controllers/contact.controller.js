const contactService = require('../services/contact.service');

/**
 * POST /api/contact   body: { name, email, message, website }
 * Emails the message to the site owner. Returns 202 once it's sent.
 */
const sendMessage = async (_req, res) => {
  // A bot filled in the hidden honeypot field: pretend it worked, send nothing
  if (!res.locals.isBot) {
    await contactService.send(res.locals.contact);
  }
  res.status(202).json({ success: true, message: 'Thanks, your message has been sent.' });
};

module.exports = { sendMessage };
