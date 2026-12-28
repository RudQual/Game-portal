// server/routes/attemptRoutes.js: playing the quiz (any logged-in player)
const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { startAttempt, useHint, submitAnswer, endAttempt } = require('../controllers/attemptController');

router.use(requireAuth);

router.post('/', startAttempt);
router.post('/:id/hint', useHint);
router.post('/:id/answer', submitAnswer);
router.post('/:id/end', endAttempt);

module.exports = router;
