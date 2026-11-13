const express = require('express');
const controller = require('../controllers/quiz.controller');

const router = express.Router();

router.get('/questions/random', controller.getRandomQuestion);
router.post('/questions/:id/answer', controller.checkAnswer);

module.exports = router;
