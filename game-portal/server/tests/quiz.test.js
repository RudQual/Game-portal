// Plays the quiz through the real API against a temporary in-memory MongoDB.
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const QuizQuestion = require('../models/QuizQuestion');
const QuizAttempt = require('../models/QuizAttempt');
const { RULES, scoreAnswer } = require('../services/quizScoring');

let mongo;
before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await QuizAttempt.init(); // build the "one active attempt" index before testing it
});
after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

const addQuestions = (count) => QuizQuestion.insertMany(Array.from({ length: count }, (_, i) => ({
  question: `Question ${i}`, options: ['right', 'wrong', 'other'], correctAnswer: 'right', hint: `Hint ${i}`, difficulty: 'easy'
})));

const newPlayer = () => {
  const id = new mongoose.Types.ObjectId().toString();
  const auth = `Bearer ${jwt.sign({ id, isAdmin: false }, process.env.JWT_SECRET)}`;
  const post = (path, body) => request(app).post(`/api/quiz/attempts${path}`).set('Authorization', auth).send(body);
  return {
    id,
    start: () => post(''),
    answer: (attempt, option, number = attempt.number) => post(`/${attempt.id}/answer`, { number, option }),
    hint: (attempt) => post(`/${attempt.id}/hint`),
    end: (attempt) => post(`/${attempt.id}/end`)
  };
};

beforeEach(async () => {
  await Promise.all([QuizQuestion.deleteMany({}), QuizAttempt.deleteMany({})]);
  await addQuestions(20);
});

describe('scoring rules', () => {
  test('correct, hint, streak bonus and wrong answers', () => {
    assert.deepEqual(scoreAnswer({ correct: true, usedHint: false, streak: 0 }), { points: 10, streak: 1 });
    assert.deepEqual(scoreAnswer({ correct: true, usedHint: true, streak: 0 }), { points: 8, streak: 1 });
    assert.deepEqual(scoreAnswer({ correct: true, usedHint: false, streak: 1 }), { points: 10, streak: 2 });
    assert.deepEqual(scoreAnswer({ correct: true, usedHint: false, streak: 2 }), { points: 15, streak: 3 });
    assert.deepEqual(scoreAnswer({ correct: false, usedHint: true, streak: 5 }), { points: -5, streak: 0 });
  });
});

describe('playing', () => {
  test('a visitor cannot start a quiz', async () => {
    assert.equal((await request(app).post('/api/quiz/attempts')).status, 401);
  });

  test('right and wrong answers change the score on the server', async () => {
    const player = newPlayer();
    let { body: attempt } = await player.start();
    let res = await player.answer(attempt, 'right');
    assert.deepEqual([res.body.correct, res.body.points, res.body.attempt.score, res.body.attempt.number], [true, 10, 10, 2]);
    res = await player.answer(res.body.attempt, 'wrong');
    assert.deepEqual([res.body.correct, res.body.points, res.body.attempt.score], [false, -5, 5]);
  });

  test('a hint costs 2 points, for that question only', async () => {
    const player = newPlayer();
    const { body: attempt } = await player.start();
    const hinted = await player.hint(attempt);
    assert.match(hinted.body.hint, /^Hint/);
    let res = await player.answer(attempt, 'right');
    assert.equal(res.body.points, 8);
    assert.equal(res.body.attempt.hint, undefined);
    res = await player.answer(res.body.attempt, 'right');
    assert.equal(res.body.points, 10);
  });

  test('the quiz stops exactly at 50 points, and no new one starts that day', async () => {
    const player = newPlayer();
    let attempt = (await player.start()).body;
    while (attempt.status === 'active') attempt = (await player.answer(attempt, 'right')).body.attempt;
    assert.deepEqual([attempt.score, attempt.endReason], [RULES.DAILY_LIMIT, 'limit']);
    assert.equal((await player.start()).status, 403);
    assert.equal((await newPlayer().start()).status, 201); // other players are unaffected
  });

  test('points from an earlier quiz today count towards the limit', async () => {
    const player = newPlayer();
    let attempt = (await player.start()).body;
    for (let i = 0; i < 3; i++) attempt = (await player.answer(attempt, 'right')).body.attempt; // 35 points
    await player.end(attempt);
    attempt = (await player.start()).body;
    while (attempt.status === 'active') attempt = (await player.answer(attempt, 'right')).body.attempt;
    assert.equal(attempt.score, 15);
  });

  test('answering every question ends the quiz', async () => {
    await QuizQuestion.deleteMany({});
    await addQuestions(2);
    const player = newPlayer();
    let attempt = (await player.start()).body;
    attempt = (await player.answer(attempt, 'wrong')).body.attempt;
    attempt = (await player.answer(attempt, 'wrong')).body.attempt;
    assert.deepEqual([attempt.status, attempt.endReason, attempt.score], ['finished', 'completed', -10]);
  });

  test('a question deleted mid-quiz is skipped without points', async () => {
    const player = newPlayer();
    const { body: attempt } = await player.start();
    await QuizQuestion.deleteMany({});
    const res = await player.answer(attempt, null);
    assert.deepEqual([res.status, res.body.points, res.body.attempt.number], [200, 0, 2]);
  });
});

describe('cheating does not work', () => {
  test('the answer is never sent to the player', async () => {
    const player = newPlayer();
    const started = await player.start();
    const answered = await player.answer(started.body, 'wrong');
    for (const res of [started, answered]) {
      assert.doesNotMatch(res.text, /correctAnswer/);
      assert.doesNotMatch(res.text, /Hint \d/);
    }
  });

  test('a score sent by the browser is ignored', async () => {
    const player = newPlayer();
    const { body: attempt } = await player.start();
    const auth = `Bearer ${jwt.sign({ id: player.id }, process.env.JWT_SECRET)}`;
    const res = await request(app).post(`/api/quiz/attempts/${attempt.id}/answer`).set('Authorization', auth)
      .send({ number: 1, option: 'wrong', score: 50, points: 50, correct: true });
    assert.equal(res.body.attempt.score, -5);
  });

  test('sending the same right answer 10 times at once scores once', async () => {
    const player = newPlayer();
    const { body: attempt } = await player.start();
    const results = await Promise.all(Array.from({ length: 10 }, () => player.answer(attempt, 'right')));
    assert.equal(results.filter((r) => r.status === 200).length, 1);
    assert.equal((await QuizAttempt.findById(attempt.id)).score, 10);
  });

  test('restarting continues the same quiz, so a bad score cannot be thrown away', async () => {
    const player = newPlayer();
    const { body: attempt } = await player.start();
    await player.answer(attempt, 'wrong');
    const again = await player.start();
    assert.deepEqual([again.body.id, again.body.score], [attempt.id, -5]);
  });

  test('ten starts at once create one attempt', async () => {
    const player = newPlayer();
    const results = await Promise.all(Array.from({ length: 10 }, () => player.start()));
    assert.equal(new Set(results.map((r) => r.body.id)).size, 1);
    assert.equal(await QuizAttempt.countDocuments({ user: player.id }), 1);
  });

  test('answers after the time limit do not count', async () => {
    const player = newPlayer();
    const { body: attempt } = await player.start();
    await QuizAttempt.updateOne({ _id: attempt.id }, { expiresAt: new Date(Date.now() - 1000) });
    const res = await player.answer(attempt, 'right');
    assert.deepEqual([res.status, res.body.attempt.endReason, res.body.attempt.score], [409, 'time', 0]);
  });

  test("another player's quiz cannot be touched", async () => {
    const { body: attempt } = await newPlayer().start();
    assert.equal((await newPlayer().answer(attempt, 'right')).status, 404);
  });

  test('an option that is not on the list is rejected without a penalty', async () => {
    const player = newPlayer();
    const { body: attempt } = await player.start();
    assert.equal((await player.answer(attempt, { $ne: null })).status, 400);
    assert.equal((await QuizAttempt.findById(attempt.id)).score, 0);
  });
});

describe('accounts', () => {
  test('register, log in, and reject a database query sent as an email', async () => {
    const account = { username: 'rudra', email: 'player@example.com', password: 'correct-horse' };
    assert.equal((await request(app).post('/api/users/register').send(account)).status, 201);
    const login = await request(app).post('/api/users/login').send(account);
    assert.equal(login.status, 200);
    assert.equal(login.body.user.isAdmin, false);
    const attack = await request(app).post('/api/users/login').send({ email: { $ne: null }, password: account.password });
    assert.equal(attack.status, 400);
  });
});
