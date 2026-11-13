const express = require('express');
const quizRoutes = require('./routes/quiz.routes');   

const app = express();
app.use(express.json());
app.use('/api/quizzes', quizRoutes);

// Centralized error handler (must be registered last)
app.use((err, req, res, next) => {
  const status = err.statusCode || 500;
  res.status(status).json({
    success: false,
    message: status === 500 ? 'Internal server error' : err.message,
  });
});

// Only start the server when run directly (not when required by tests)
if (require.main === module) {
  app.listen(3000, () => console.log('API running on http://localhost:3000'));
}

module.exports = app;
