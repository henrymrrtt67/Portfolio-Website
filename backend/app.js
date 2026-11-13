const express = require('express');
const quizRoutes = require('./routes/quiz.routes');
const { securityHeaders, apiLimiter, notFound, errorHandler } = require('./middleware/security');

const app = express();

app.disable('x-powered-by');
// If deployed behind a reverse proxy (nginx, Render, Fly, etc.), uncomment so
// rate limiting sees the real client IP instead of the proxy's:
// app.set('trust proxy', 1);

app.use(securityHeaders);
app.use(express.json({ limit: '1kb' })); // payloads here are tiny
app.use('/api', apiLimiter);
app.use('/api/quizzes', quizRoutes);

app.use(notFound);
app.use(errorHandler); // must be registered last

// Only start the server when run directly (not when required by tests)
if (require.main === module) {
  app.listen(3000, () => console.log('API running on http://localhost:3000'));
}

module.exports = app;
