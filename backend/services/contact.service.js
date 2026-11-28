/**
 * Sends contact form messages to the site owner by email, through Gmail.
 *
 * Needs GMAIL_USER (the Gmail address to send from) and GMAIL_APP_PASSWORD
 * (an app password for that account, created at myaccount.google.com/apppasswords).
 * Messages go to CONTACT_TO, or to GMAIL_USER if that isn't set.
 *
 * Each email comes from your own address, with the visitor's address as Reply-To,
 * so pressing Reply in Gmail answers the visitor. (Sending "from" the visitor's
 * own address would fail email providers' anti-forgery checks.)
 */

const nodemailer = require('nodemailer');
const HttpError = require('../utils/http-error');

const createGmailTransport = (user, pass) =>
  nodemailer.createTransport({
    service: 'gmail',
    // Google shows app passwords in groups of four; the spaces aren't part of it
    auth: { user, pass: pass.replace(/\s+/g, '') },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

const createContactService = ({
  user = process.env.GMAIL_USER,
  pass = process.env.GMAIL_APP_PASSWORD,
  to = process.env.CONTACT_TO || process.env.GMAIL_USER,
  transport,
} = {}) => {
  const configured = Boolean(transport || (user && pass));
  let mailer = transport;

  /** Sends one message. Input must already be validated (see middleware/validate.js). */
  const send = async ({ name, email, subject, message }) => {
    if (!configured || !to) throw new HttpError(503, 'The contact form isn’t set up yet');
    mailer ??= createGmailTransport(user, pass);

    try {
      await mailer.sendMail({
        from: { name: 'Portfolio contact form', address: user || to },
        to,
        replyTo: { name, address: email },
        // The visitor's own summary first, so the inbox shows what they want at a glance
        subject: `Portfolio: ${subject} (from ${name})`,
        // Plain text only, so nothing a visitor writes can be rendered as HTML
        text: `${message}\n\n---\nSubject: ${subject}\nFrom: ${name} <${email}>\nSent from the contact form on your portfolio. Reply to this email to answer them.`,
      });
    } catch (err) {
      console.error(`Contact form: sending failed: ${err.message}`);
      throw new HttpError(502, 'Your message couldn’t be sent');
    }
  };

  return { send, configured };
};

module.exports = createContactService();
module.exports.createContactService = createContactService;
