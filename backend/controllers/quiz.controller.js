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
 
const resourceService = require('../services/quiz.service');
 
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
 
/** GET /resources?page=1&limit=10 */
const getAll = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
 
  const { items, total } = await resourceService.findAll({ page, limit });
 
  res.status(200).json({
    success: true,
    data: items,
    meta: { page, limit, total },
  });
});
 
/** GET /resources/:id */
const getById = asyncHandler(async (req, res) => {
  const resource = await resourceService.findById(req.params.id);
 
  if (!resource) {
    throw new HttpError(404, 'Resource not found');
  }
 
  res.status(200).json({ success: true, data: resource });
});
 
/** POST /resources */
const create = asyncHandler(async (req, res) => {
  const { name, description } = req.body;
 
  if (!name) {
    throw new HttpError(400, 'Name is required');
  }
 
  const resource = await resourceService.create({ name, description });
 
  res.status(201).json({ success: true, data: resource });
});
 
/** PUT /resources/:id */
const update = asyncHandler(async (req, res) => {
  const resource = await resourceService.update(req.params.id, req.body);
 
  if (!resource) {
    throw new HttpError(404, 'Resource not found');
  }
 
  res.status(200).json({ success: true, data: resource });
});
 
/** DELETE /resources/:id */
const remove = asyncHandler(async (req, res) => {
  const deleted = await resourceService.remove(req.params.id);
 
  if (!deleted) {
    throw new HttpError(404, 'Resource not found');
  }
 
  res.status(204).send();
});
 
module.exports = { getAll, getById, create, update, remove, HttpError };