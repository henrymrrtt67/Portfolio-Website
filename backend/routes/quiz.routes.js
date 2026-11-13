const express = require('express');
const controller = require('../controllers/quiz.controller');

const router = express.Router();

// Question routes must be registered before '/:id' so they aren't captured by it
router.get('/questions/random', controller.getRandomQuestion);
router.post('/questions/:id/answer', controller.checkAnswer);

router.route('/')
    .get(controller.getAll)
    .post(controller.create);

router.route('/:id')
    .get(controller.getById)
    .put(controller.update)
    .delete(controller.remove);

module.exports = router;
 