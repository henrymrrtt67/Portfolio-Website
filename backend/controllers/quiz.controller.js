/**
 * Resource Controller Template (Express.js)
 *
 * Replace "Quiz" / "quizService" with your own entity
 * (e.g. User / userService, Product / productService).
 *
 * Responsibilities of a controller:
 *   - Read input from req (params, query, body)
 *   - Call the service layer (business logic / DB access lives there)
 *   - Send the HTTP response
 *   - Forward errors to the error-handling middleware via next(err)
 */
 
const quizService = require('../services/quiz.service');
 
// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
 
/** Wraps async handlers so rejected promises reach Express' error middleware. */
const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
 
const HttpError = require('../utils/http-error');
 
// ---------------------------------------------------------------------------
// Controller methods
// ---------------------------------------------------------------------------
 
 

 
/**
 * GET /questions/random?exclude=q1,q2
 * Returns one not-yet-asked question with 4 shuffled answers. The correct
 * answer is NOT included so it can't be read from the network tab.
 * When every question has been asked, `data` is null so the client can finish.
 */
const getRandomQuestion = asyncHandler(async (_req, res) => {
  // Parsed and validated by middleware/validate.js (excludeQuery)
  const exclude = res.locals.excludeIds ?? [];

  const { question, total, remaining } = await quizService.getRandomQuestion(exclude);

  if (total === 0) {
    throw new HttpError(404, 'No questions available');
  }

  res.status(200).json({ success: true, data: question, meta: { total, remaining } });
});

/**
 * POST /questions/:id/answer   body: { answerId }
 * Checks the submitted answer and reveals the correct one.
 */
const checkAnswer = asyncHandler(async (req, res) => {
  // id and answerId are validated by middleware/validate.js
  const { answerId } = req.body;

  const result = await quizService.checkAnswer(req.params.id, answerId);

  if (!result) {
    throw new HttpError(404, 'Question not found');
  }

  res.status(200).json({ success: true, data: result });
});

module.exports = {
  getRandomQuestion,
  checkAnswer,
  HttpError,
};