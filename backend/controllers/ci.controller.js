const ciService = require('../services/ci.service');

/**
 * GET /api/ci
 * Latest CI run for each project card: { project, state, updatedAt, url }.
 * state is passing, failing, running or unknown. Projects visitors can run
 * also have canRun: true and nextRunAt (null, or when the cooldown ends).
 */
const getStatuses = async (_req, res) => {
  const statuses = await ciService.getStatuses();
  // Not cached by browsers: the run button's cooldown has to be current
  res.set('Cache-Control', 'no-store');
  res.status(200).json({ success: true, data: statuses });
};

/**
 * POST /api/ci/:project/run
 * Starts a CI run for a project that allows it. Returns 202 with the new status.
 */
const startRun = async (req, res) => {
  try {
    const status = await ciService.startRun(req.params.project);
    res.status(202).json({ success: true, data: status });
  } catch (err) {
    if (err.retryAfter) res.set('Retry-After', String(err.retryAfter));
    throw err;
  }
};

module.exports = { getStatuses, startRun };
