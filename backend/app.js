const express = require('express');
const helmet = require('helmet');
const quizRoutes = require('./routes/quiz.routes');
const ciRoutes = require('./routes/ci.routes');
const contactRoutes = require('./routes/contact.routes');
const { securityHeaders, apiLimiter, notFound, errorHandler } = require('./middleware/security');

const app = express();

app.disable('x-powered-by');
// If deployed behind a reverse proxy (nginx, Render, Fly, etc.), uncomment so
// rate limiting sees the real client IP instead of the proxy's:
// app.set('trust proxy', 1);

app.use('/api', securityHeaders);
// Contact messages need more room; this runs first, and the 1kb parser below skips bodies already read
app.use('/api/contact', express.json({ limit: '16kb' }));
app.use('/api', express.json({ limit: '1kb' })); // other payloads here are tiny
app.use('/api', apiLimiter);
app.use('/api/quizzes', quizRoutes);
app.use('/api/ci', ciRoutes);
app.use('/api/contact', contactRoutes);

// In the single-container build, the Astro site is built to static files and
// served from here. STATIC_DIR is set by the Dockerfile; unset in local dev.
if (process.env.STATIC_DIR) {
  // Helmet's default CSP allows same-origin scripts and Google Fonts (https:)
  app.use(helmet(), express.static(process.env.STATIC_DIR));
}

app.use(notFound);
app.use(errorHandler); // must be registered last

// Only start the server when run directly (not when required by tests)
if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`Server running on http://localhost:${port}`));
}

module.exports = app;
