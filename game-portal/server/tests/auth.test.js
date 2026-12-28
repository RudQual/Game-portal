// Run with: npm test
// The database calls are replaced with fakes, so no MongoDB is needed.
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';

const { test, describe, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../app');
const QuizQuestion = require('../models/QuizQuestion');
const User = require('../models/User');

const ID = '507f1f77bcf86cd799439011';
const NEW_QUESTION = { question: '2 + 2?', options: ['3', '4'], correctAnswer: '4', difficulty: 'easy' };

const makeToken = (data, secret = process.env.JWT_SECRET, options = { expiresIn: '1h' }) =>
  jwt.sign({ id: ID, ...data }, secret, options);
const playerToken = makeToken({ isAdmin: false });
const adminToken = makeToken({ isAdmin: true });
const bearer = (token) => `Bearer ${token}`;

let saved;
let deleted;
let updated;
beforeEach(() => {
  mock.restoreAll();
  saved = mock.method(QuizQuestion.prototype, 'save', async () => {});
  deleted = mock.method(QuizQuestion, 'findByIdAndDelete', async () => null);
  updated = mock.method(QuizQuestion, 'findByIdAndUpdate', async () => NEW_QUESTION);
  mock.method(QuizQuestion, 'find', async () => [NEW_QUESTION]);
  mock.method(User, 'findById', async (id) => (id === ID ? { username: 'rudra', isAdmin: false } : null));
});

describe('requireAuth: who are you?', () => {
  test('no token: 401', async () => {
    const res = await request(app).get('/api/quiz');
    assert.equal(res.status, 401);
  });

  test('header without "Bearer": 401', async () => {
    const res = await request(app).get('/api/quiz').set('Authorization', `Basic ${playerToken}`);
    assert.equal(res.status, 401);
  });

  test('nonsense token: 401', async () => {
    const res = await request(app).get('/api/quiz').set('Authorization', bearer('not-a-real-token'));
    assert.equal(res.status, 401);
  });

  test('admin token forged with the old public secret: 401', async () => {
    const forged = makeToken({ isAdmin: true }, 'your_jwt_secret_key');
    const res = await request(app).get('/api/quiz').set('Authorization', bearer(forged));
    assert.equal(res.status, 401);
  });

  test('expired token: 401', async () => {
    const old = makeToken({}, process.env.JWT_SECRET, { expiresIn: -10 });
    const res = await request(app).get('/api/quiz').set('Authorization', bearer(old));
    assert.equal(res.status, 401);
  });

  test('valid token: the request goes through, and the profile uses its id', async () => {
    const res = await request(app).get('/api/users/profile').set('Authorization', bearer(playerToken));
    assert.equal(res.status, 200);
    assert.equal(res.body.username, 'rudra');
  });
});

describe('requireAdmin: are you allowed?', () => {
  test('only an admin can list questions, because the list includes the answers', async () => {
    const player = await request(app).get('/api/quiz').set('Authorization', bearer(playerToken));
    const admin = await request(app).get('/api/quiz').set('Authorization', bearer(adminToken));
    assert.deepEqual([player.status, admin.status], [403, 200]);
    assert.equal(admin.body[0].correctAnswer, '4');
  });

  test('a visitor cannot add, edit or delete questions', async () => {
    const add = await request(app).post('/api/quiz').send(NEW_QUESTION);
    const edit = await request(app).put(`/api/quiz/${ID}`).send(NEW_QUESTION);
    const remove = await request(app).delete(`/api/quiz/${ID}`);
    assert.deepEqual([add.status, edit.status, remove.status], [401, 401, 401]);
    assert.equal(saved.mock.callCount() + updated.mock.callCount() + deleted.mock.callCount(), 0);
  });

  test('a normal player gets 403, and nothing changes', async () => {
    const auth = bearer(playerToken);
    const add = await request(app).post('/api/quiz').set('Authorization', auth).send(NEW_QUESTION);
    const edit = await request(app).put(`/api/quiz/${ID}`).set('Authorization', auth).send(NEW_QUESTION);
    const remove = await request(app).delete(`/api/quiz/${ID}`).set('Authorization', auth);
    assert.deepEqual([add.status, edit.status, remove.status], [403, 403, 403]);
    assert.equal(saved.mock.callCount() + updated.mock.callCount() + deleted.mock.callCount(), 0);
  });

  test('an admin can add, edit and delete', async () => {
    const auth = bearer(adminToken);
    const add = await request(app).post('/api/quiz').set('Authorization', auth).send(NEW_QUESTION);
    const edit = await request(app).put(`/api/quiz/${ID}`).set('Authorization', auth).send(NEW_QUESTION);
    const remove = await request(app).delete(`/api/quiz/${ID}`).set('Authorization', auth);
    assert.deepEqual([add.status, edit.status, remove.status], [201, 200, 200]);
    assert.deepEqual([saved.mock.callCount(), updated.mock.callCount(), deleted.mock.callCount()], [1, 1, 1]);
  });
});
