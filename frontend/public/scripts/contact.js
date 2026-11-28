// Contact form: sends the message to /api/contact, which emails it to Henry
// with the visitor's address as Reply-To.
document.addEventListener('DOMContentLoaded', function () {
  // Where the API lives: same site by default, or another server (set at build time)
  var API_BASE = (document.querySelector('meta[name="api-base"]') || {}).content || '';
  var form = document.getElementById('contact-form');
  var statusEl = document.getElementById('contact-status');
  if (!form || !statusEl) return;

  var button = form.querySelector('.contact-send');
  var FALLBACK = 'Your message couldn’t be sent. Please email softwarewithhenry@gmail.com instead.';

  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = 'contact-status' + (kind ? ' is-' + kind : '');
  }

  // Inline check before sending, so people get feedback without a round trip
  function firstProblem() {
    var fields = form.elements;
    if (!fields.name.value.trim()) return [fields.name, 'Please fill in your name.'];
    if (!fields.email.value.trim()) return [fields.email, 'Please fill in your email.'];
    if (!fields.email.checkValidity()) return [fields.email, 'Please enter a valid email address.'];
    if (!fields.subject.value.trim()) return [fields.subject, 'Please add a subject.'];
    if (!fields.message.value.trim()) return [fields.message, 'Please write a message.'];
    return null;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();

    var problem = firstProblem();
    if (problem) {
      setStatus(problem[1], 'error');
      problem[0].focus();
      return;
    }

    var fields = form.elements;
    button.disabled = true;
    button.textContent = 'Sending…';
    setStatus('', null);

    fetch(API_BASE + '/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'portfolio' },
      body: JSON.stringify({
        name: fields.name.value,
        email: fields.email.value,
        subject: fields.subject.value,
        message: fields.message.value,
        website: fields.website.value,
      }),
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          if (res.ok) {
            form.reset();
            setStatus('Thanks, your message has been sent. I’ll reply to your email soon.', 'ok');
          } else if (res.status === 400 || res.status === 429) {
            setStatus(body.message || FALLBACK, 'error');
          } else {
            setStatus(FALLBACK, 'error');
          }
        });
      })
      .catch(function () { setStatus(FALLBACK, 'error'); })
      .then(function () {
        button.disabled = false;
        button.textContent = 'Send message';
      });
  });
});
