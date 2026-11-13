const express = require('express');
const controller = require('../controllers/quiz.controller');
const validate = require('../middleware/validate');

const router = express.Router();

router.get('/questions/random', validate.excludeQuery, controller.getRandomQuestion);
router.post(
  '/questions/:id/answer',
  validate.questionIdParam,
  validate.answerBody,
  controller.checkAnswer,
);

module.exports = router;
