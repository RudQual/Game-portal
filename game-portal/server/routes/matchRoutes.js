// server/routes/matchRoutes.js: online games against another person
const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { matchLimit } = require('../middleware/limits');
const { createMatch, quickMatch, getMatch, joinMatch, playMove, resignMatch, rematch, streamMatch } = require('../controllers/matchController');

router.use(requireAuth);
router.post('/', matchLimit, createMatch);
router.post('/quick', matchLimit, quickMatch);
router.get('/:code', getMatch);
router.get('/:code/events', streamMatch);
router.post('/:code/join', joinMatch);
router.post('/:code/moves', playMove);
router.post('/:code/resign', resignMatch);
router.post('/:code/rematch', matchLimit, rematch);

module.exports = router;
