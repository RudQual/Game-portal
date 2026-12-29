// Plays solo games through the real API, honestly and not.
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const GameRun = require('../models/GameRun');
const User = require('../models/User');
const { findSoloGame } = require('../services/replay');
const { dayOf, gameOf, seedOf, streakOf } = require('../services/daily');

let mongo;
before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await GameRun.init(); // waits for the indexes: one of them is a rule
});
after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(() => Promise.all([GameRun.deleteMany({}), User.deleteMany({})]));

const newPlayer = async (username) => {
  const user = await User.create({ username, email: `${username}@test.local`, password: 'x' });
  const auth = `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET)}`;
  const post = (path, body) => request(app).post(`/api/runs${path}`).set('Authorization', auth).send(body);
  return {
    start: async (game = '2048') => (await post('', { game })).body,
    finish: (run, moves) => post(`/${run.id}/finish`, { moves }),
    post,
    mine: async () => (await request(app).get('/api/runs/daily/mine').set('Authorization', auth)).body
  };
};

/** Plays until the end, always with the first move that is possible. */
const playToEnd = (id, seed, limit = Infinity) => {
  const game = findSoloGame(id);
  let state = game.newGame(seed);
  let moves = '';
  while (!game.result(state).over && moves.length < limit) {
    moves += game.legalMoves(state)[0];
    state = game.applyMove(state, moves.at(-1));
  }
  return { moves, score: game.result(state).score };
};
const startedLongAgo = (run) => GameRun.updateOne({ _id: run.id }, { startedAt: new Date(Date.now() - 60 * 60 * 1000) });

test('the server works out the score from the moves', async () => {
  const ann = await newPlayer('ann');
  const run = await ann.start();
  const { moves, score } = playToEnd('2048', run.seed);
  await startedLongAgo(run);
  const res = await ann.finish(run, moves);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { score, best: score, rank: 1 });
  assert.ok(score > 0);
});

test('invented, unfinished, foreign and impossible games are refused', async () => {
  const ann = await newPlayer('ann');
  const cases = {
    'not over': (seed) => playToEnd('2048', seed, 20).moves,
    'moves of another game': (seed) => playToEnd('2048', seed + 1).moves,
    'not a move': () => 'LRXX',
    'no moves': () => '',
    'not text': () => ['L', 'R'],
    'far too many': () => 'LR'.repeat(15_000)
  };
  for (const [name, moves] of Object.entries(cases)) {
    const run = await ann.start();
    await startedLongAgo(run);
    assert.equal((await ann.finish(run, moves(run.seed))).status, 400, name);
    // and there is no second try
    assert.equal((await ann.finish(run, playToEnd('2048', run.seed).moves)).status, 404, name);
  }
  assert.deepEqual((await request(app).get('/api/runs/top/2048')).body, []);
});

test('a game played faster than possible is refused', async () => {
  const ann = await newPlayer('ann');
  const run = await ann.start('snake');
  const { moves } = playToEnd('snake', run.seed);
  const res = await ann.finish(run, moves);
  assert.equal(res.status, 400);
  assert.match(res.body.message, /Faster/);
});

test('a game counts once, even when it is sent twice at the same moment', async () => {
  const ann = await newPlayer('ann');
  const run = await ann.start();
  await startedLongAgo(run);
  const { moves } = playToEnd('2048', run.seed);
  const answers = await Promise.all([ann.finish(run, moves), ann.finish(run, moves), ann.finish(run, moves)]);
  assert.equal(answers.filter((a) => a.status === 200).length, 1);
  assert.equal(await GameRun.countDocuments({ status: 'finished' }), 1);
});

test("nobody can finish somebody else's game", async () => {
  const [ann, bob] = [await newPlayer('ann'), await newPlayer('bob')];
  const run = await ann.start();
  await startedLongAgo(run);
  assert.equal((await bob.finish(run, playToEnd('2048', run.seed).moves)).status, 404);
  assert.equal((await bob.post('/not-an-id/finish', { moves: 'L' })).status, 404);
});

test('login is needed to play for points, and only some games have a leaderboard', async () => {
  assert.equal((await request(app).post('/api/runs').send({ game: '2048' })).status, 401);
  const ann = await newPlayer('ann');
  for (const game of ['minesweeper', 'nope', undefined, { $ne: 1 }]) assert.equal((await ann.post('', { game })).status, 404);
  assert.equal((await request(app).get('/api/runs/top/minesweeper')).status, 404);
});

test('the leaderboard has the best game of each player, and no email addresses', async () => {
  for (const [name, scores] of Object.entries({ ann: [50, 300], bob: [200, 100], cat: [300] })) {
    await newPlayer(name);
    const user = await User.findOne({ username: name });
    for (const score of scores) {
      await GameRun.create({ user, game: 'snake', seed: 1, status: 'finished', score, moves: 9, finishedAt: new Date(2030, 1, name === 'cat' ? 2 : 1) });
    }
  }
  const { body } = await request(app).get('/api/runs/top/snake');
  assert.deepEqual(body.map((row) => [row.username, row.score]), [['ann', 300], ['cat', 300], ['bob', 200]]);
  assert.ok(!JSON.stringify(body).includes('@'));
});

test('the game of the day is the same for everybody, and each player has one try', async () => {
  const [ann, bob] = [await newPlayer('ann'), await newPlayer('bob')];
  const tries = await Promise.all([ann.post('/daily'), ann.post('/daily'), ann.post('/daily')]);
  assert.deepEqual(tries.map((t) => t.status).sort(), [201, 409, 409]);
  const first = tries.find((t) => t.status === 201).body;
  const second = (await bob.post('/daily')).body;
  assert.deepEqual([first.seed, first.game], [second.seed, second.game]);
  assert.equal((await request(app).post('/api/runs/daily')).status, 401);

  const { moves, score } = playToEnd(first.game, first.seed);
  await startedLongAgo(first);
  // Ann's better score from another day doesn't count here
  await GameRun.create({ user: await User.findOne({ username: 'ann' }), game: first.game, seed: 1, status: 'finished', score: score + 100, moves: 9, finishedAt: new Date() });
  assert.deepEqual((await ann.finish(first, moves)).body, { score, best: score, rank: score ? 1 : null });

  const { body } = await request(app).get('/api/runs/daily');
  assert.equal(body.game, first.game);
  assert.equal(body.seed, undefined, 'the seed is only for players who started');
  assert.deepEqual(body.top.map((row) => row.username), score ? ['ann'] : []);
  assert.deepEqual(await ann.mine(), { today: { status: 'finished', score }, streak: 1 });
  assert.deepEqual(await bob.mine(), { today: { status: 'active' }, streak: 0 });
  assert.equal((await ann.start(first.game)).seed === first.seed, false, 'normal games go on as before');
});

test('every day has another seed, and the games take turns', () => {
  const days = Array.from({ length: 30 }, (_, i) => dayOf(new Date(Date.UTC(2026, 11, 20 + i))));
  assert.equal(new Set(days.map(seedOf)).size, 30);
  assert.deepEqual([...new Set(days.map(gameOf))].sort(), ['2048', 'snake', 'snake-cube']);
  days.slice(1).forEach((day, i) => assert.notEqual(gameOf(day), gameOf(days[i])));
  for (const day of days) assert.ok(findSoloGame(gameOf(day)).ranked);
});

test('a streak counts days in a row, and today may still be missing', () => {
  const today = '2027-01-02';
  assert.equal(streakOf([], today), 0);
  assert.equal(streakOf(['2027-01-02'], today), 1);
  assert.equal(streakOf(['2026-12-31', '2027-01-01'], today), 2);
  assert.equal(streakOf(['2026-12-30', '2026-12-31', '2027-01-02'], today), 1);
  assert.equal(streakOf(['2026-12-31'], today), 0);
});
