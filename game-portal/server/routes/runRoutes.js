// server/routes/runRoutes.js: solo games and their leaderboards
const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { startRun, finishRun, topRuns, dailyGame, myDaily, startDaily } = require('../controllers/runController');

router.get('/top/:game', topRuns);
router.get('/daily', dailyGame);
router.get('/daily/mine', requireAuth, myDaily);
router.post('/daily', requireAuth, startDaily);
router.post('/', requireAuth, startRun);
router.post('/:id/finish', requireAuth, finishRun);

module.exports = router;
