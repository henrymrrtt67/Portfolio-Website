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
 
/** Small custom error so the error middleware can read a status code. */
class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}
 
// ---------------------------------------------------------------------------
// Controller methods
// ---------------------------------------------------------------------------
 
 

 
/**
 * GET /questions/random
 * Returns one question with 4 shuffled answers. The correct answer is NOT
 * included so it can't be read from the network tab.
 */
const getRandomQuestion = asyncHandler(async (req, res) => {
  const question = await quizService.getRandomQuestion();

  if (!question) {
    throw new HttpError(404, 'No questions available');
  }

  res.status(200).json({ success: true, data: question });
});

/**
 * POST /questions/:id/answer   body: { answerId }
 * Checks the submitted answer and reveals the correct one.
 */
const checkAnswer = asyncHandler(async (req, res) => {
  const { answerId } = req.body ?? {};

  if (!answerId) {
    throw new HttpError(400, 'answerId is required');
  }

  const result = await quizService.checkAnswer(req.params.id, answerId);

  if (!result) {
    throw new HttpError(404, 'Question not found');
  }

  res.status(200).json({ success: true, data: result });
});

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
  getRandomQuestion,
  checkAnswer,
  HttpError,
};