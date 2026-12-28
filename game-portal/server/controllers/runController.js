// server/controllers/runController.js: solo games that count, and the leaderboards.
const crypto = require('crypto');
const mongoose = require('mongoose');
const GameRun = require('../models/GameRun');
const { checkRun, findSoloGame } = require('../services/replay');

const DAY = 24 * 60 * 60 * 1000;
const TOP = 10;

const rankedGame = (id) => {
  const game = typeof id === 'string' && findSoloGame(id);
  return game && game.ranked ? game : null;
};

/** The best game of every player, best first. */
const bestRuns = (game) => [
  { $match: { game, status: 'finished', score: { $gt: 0 } } },
  { $sort: { score: -1, finishedAt: 1 } }, // the same score: who had it first
  { $group: { _id: '$user', score: { $first: '$score' }, moves: { $first: '$moves' }, finishedAt: { $first: '$finishedAt' } } },
  { $sort: { score: -1, finishedAt: 1 } }
];

// POST /api/runs { game }
const startRun = async (req, res) => {
  const game = rankedGame(req.body?.game);
  if (!game) return res.status(404).json({ message: 'This game has no leaderboard' });

  const run = await GameRun.create({
    user: req.user.id,
    game: game.id,
    seed: crypto.randomInt(2 ** 32),
    expiresAt: new Date(Date.now() + DAY)
  });
  return res.status(201).json({ id: run.id, seed: run.seed });
};

// POST /api/runs/:id/finish { moves: "LURD..." }
const finishRun = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'No such game' });
  const mine = { _id: req.params.id, user: req.user.id, status: 'active' };
  const run = await GameRun.findOne(mine);
  if (!run) return res.status(404).json({ message: 'No such game, or it is already finished' });

  const now = new Date();
  const { refused, score, moves } = checkRun({ game: run.game, seed: run.seed, moves: req.body?.moves, elapsed: now - run.startedAt });

  // Also asks for "active" here: when two requests arrive together, only one of them counts.
  // A refused game is over too, so nobody can try until something works.
  const saved = await GameRun.findOneAndUpdate(mine, {
    $set: refused ? { status: 'refused', finishedAt: now } : { status: 'finished', score, moves, finishedAt: now },
    $unset: { expiresAt: 1 }
  });
  if (!saved) return res.status(409).json({ message: 'This game is already finished' });
  if (refused) return res.status(400).json({ message: refused });

  const best = await GameRun.findOne({ user: req.user.id, game: run.game, status: 'finished' }).sort({ score: -1 });
  const [{ better = 0 } = {}] = await GameRun.aggregate([...bestRuns(run.game), { $match: { score: { $gt: best.score } } }, { $count: 'better' }]);
  return res.json({ score, best: best.score, rank: better + 1 });
};

// GET /api/runs/top/:game (no login needed)
const topRuns = async (req, res) => {
  const game = rankedGame(req.params.game);
  if (!game) return res.status(404).json({ message: 'This game has no leaderboard' });

  const rows = await GameRun.aggregate([
    ...bestRuns(game.id),
    { $limit: TOP },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    // Only the name leaves the server, never the email address
    { $project: { _id: 0, score: 1, moves: 1, finishedAt: 1, username: { $ifNull: [{ $first: '$user.username' }, 'Deleted player'] } } }
  ]);
  return res.json(rows);
};

module.exports = { startRun, finishRun, topRuns };
