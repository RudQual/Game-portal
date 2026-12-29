// The database is faked: these tests are only about counting.
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';

const { test, before, mock } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../app');
const User = require('../models/User');

let hash;
before(async () => {
  hash = await bcrypt.hash('right', 4);
  mock.method(User, 'findOne', async () => ({ id: '507f1f77bcf86cd799439011', username: 'ann', password: hash }));
});
app.set('trust proxy', 1); // so that a test can be a visitor from anywhere

const login = async (email, password, address = '10.0.0.1') =>
  (await request(app).post('/api/users/login').set('X-Forwarded-For', address).send({ email, password })).status;

test('guessing a password stops after 10 failures, for that account and address only', async () => {
  for (let i = 0; i < 10; i++) assert.notEqual(await login('ann@test.local', `guess ${i}`), 429);
  assert.equal(await login('ann@test.local', 'right'), 429, 'even with the right password');
  assert.equal(await login(' ANN@test.local', 'x'), 429, 'spelling it differently is no way around');
  assert.equal(await login('ann@test.local', 'right', '10.0.0.2'), 200, 'the real Ann, somewhere else, can still log in');
  assert.equal(await login('bob@test.local', 'right'), 200);
});

test('logins that work are not counted', async () => {
  for (let i = 0; i < 15; i++) assert.equal(await login('cat@test.local', 'right', '10.0.0.3'), 200);
});

test('one password on many accounts stops as well', async () => {
  const answers = [];
  for (let i = 0; i < 61; i++) answers.push(await login(`user${i}@test.local`, 'password1', '10.0.0.4'));
  assert.equal(answers.filter((status) => status === 429).length, 1);
  assert.equal(answers.at(-1), 429);
});

test('an account without an email can\'t break the limit', async () => {
  for (const email of [undefined, null, { $ne: 1 }, ['a']]) assert.ok([400, 401].includes(await login(email, 'x', '10.0.0.5')), String(email));
});

test('new accounts are limited per address', async () => {
  const register = () => request(app).post('/api/users/register').send({});
  const answers = [];
  for (let i = 0; i < 21; i++) answers.push((await register()).status);
  assert.deepEqual(answers.map((status) => status === 429), [...Array(20).fill(false), true]);
});
