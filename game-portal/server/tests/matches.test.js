// Two players, a referee, and everything that can go wrong between them.
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const Match = require('../models/Match');
const Lobby = require('../models/Lobby');
const User = require('../models/User');
const { watchers } = require('../services/live');

let mongo;
let server;
let base;
before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Match.init();
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://localhost:${server.address().port}/api/matches`;
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(() => Promise.all([Match.deleteMany({}), User.deleteMany({}), Lobby.deleteMany({})]));

const newPlayer = async (username, options = {}) => {
  const user = await User.create({ username, email: `${username}@test.local`, password: 'x' });
  const headers = { Authorization: `Bearer ${jwt.sign({ id: user.id }, process.env.JWT_SECRET, options)}`, 'Content-Type': 'application/json' };
  const send = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
    return { status: res.status, ...(await res.json()) };
  };
  return {
    id: user.id,
    create: (game = 'connect-four') => send('POST', '', { game }),
    quick: (game = 'connect-four') => send('POST', '/quick', { game }),
    get: (code) => send('GET', `/${code}`),
    join: (code) => send('POST', `/${code}/join`),
    play: (code, move, seen) => send('POST', `/${code}/moves`, { move, seen }),
    resign: (code) => send('POST', `/${code}/resign`),
    rematch: (code) => send('POST', `/${code}/rematch`),
    /** Opens the live stream. `next()` waits for the next message. */
    watch: async (code) => {
      const leave = new AbortController();
      const res = await fetch(`${base}/${code}/events`, { headers, signal: leave.signal });
      if (res.status !== 200) return { status: res.status };
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let text = '';
      const next = async () => {
        while (!text.includes('\n\n')) {
          const { value, done } = await reader.read();
          if (done) return null;
          text += value;
        }
        const end = text.indexOf('\n\n');
        const message = text.slice(0, end);
        text = text.slice(end + 2);
        return message.startsWith('data: ') ? JSON.parse(message.slice(6)) : next();
      };
      return { status: 200, type: res.headers.get('content-type'), next, leave: () => leave.abort() };
    }
  };
};

/** Two players in a match. The first one returned begins. */
const pairUp = async (game) => {
  const [ann, bob] = [await newPlayer('ann'), await newPlayer('bob')];
  const { code } = await ann.create(game);
  const { you } = await bob.join(code);
  return { code, first: you === 0 ? bob : ann, second: you === 0 ? ann : bob };
};
const timeIsUp = (code) => Match.updateOne({ code }, { moveBy: new Date(Date.now() - 5000) });

test('a whole game: the server says who won', async () => {
  const { code, first, second } = await pairUp();
  for (let i = 0; i < 6; i++) {
    const res = await (i % 2 ? second : first).play(code, i % 2, i);
    assert.deepEqual([res.status, res.state, res.moves.length], ['playing', undefined, i + 1]);
  }
  const end = await first.play(code, 0, 6);
  assert.deepEqual([end.status, end.winner, end.reason, end.you, end.timeLeft], ['over', 0, 'board', 0, null]);
  assert.equal((await second.play(code, 1, 7)).message, 'The game is over');
  assert.equal((await second.get(code)).winner, 0);
});

test('a board that fills up is a draw', async () => {
  const { code, first, second } = await pairUp();
  const moves = [0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 2, 3, 2, 3, 3, 2, 3, 2, 2, 3, 2, 3, 4, 5, 4, 5, 5, 4, 5, 4, 4, 5, 4, 5, 6, 6, 6, 6, 6, 6];
  let res;
  for (const [i, move] of moves.entries()) res = await (i % 2 ? second : first).play(code, move, i);
  assert.deepEqual([res.status, res.winner, res.reason], ['over', null, 'board']);
});

test('refuses moves that are not allowed, and nothing changes', async () => {
  const { code, first, second } = await pairUp();
  const eve = await newPlayer('eve');
  const cases = [
    [second, 0, 0, 409, "It isn't your turn"],
    [eve, 0, 0, 403, 'You are only watching this match'],
    [first, 7, 0, 400, "This move isn't possible"],
    [first, -1, 0, 400, "This move isn't possible"],
    [first, 0, 1, 409, 'The board has changed'],
    [first, '0', 0, 400, 'This is not a move'],
    [first, 0, { $gt: 0 }, 400, 'This is not a move'],
    [first, 0.5, 0, 400, 'This is not a move'],
    [first, 0, undefined, 400, 'This is not a move']
  ];
  for (const [player, move, seen, , message] of cases) assert.equal((await player.play(code, move, seen)).message, message);
  assert.equal((await first.play('NOSUCHXX', 0, 0)).message, 'There is no such match');
  assert.deepEqual((await first.get(code)).moves, []);
  for (let i = 0; i < 6; i++) await (i % 2 ? second : first).play(code, 3, i);
  assert.equal((await first.play(code, 3, 6)).message, "This move isn't possible", 'the column is full');
});

test('a move that is sent again counts once', async () => {
  const { code, first, second } = await pairUp();
  await first.play(code, 3, 0);
  assert.deepEqual((await first.play(code, 3, 0)).moves, [3]);
  await second.play(code, 3, 1);
  assert.deepEqual((await first.play(code, 3, 0)).moves, [3, 3], 'even after the answer to it');
  assert.equal((await second.play(code, 3, 0)).message, 'The board has changed', 'but only for the player who made it');
  const answers = await Promise.all(Array.from({ length: 8 }, () => first.play(code, 5, 2)));
  assert.ok(answers.every((a) => a.moves?.length === 3), JSON.stringify(answers));
});

test('two tabs, two different moves at once: one of them counts', async () => {
  const { code, first } = await pairUp();
  const answers = await Promise.all([0, 1, 2, 3, 4, 5, 6].map((move) => first.play(code, move, 0)));
  assert.equal(answers.filter((a) => a.moves).length, 1);
  assert.equal((await first.get(code)).moves.length, 1);
});

test('one seat, many people: one gets it, the others can watch', async () => {
  const ann = await newPlayer('ann');
  const { code } = await ann.create();
  assert.equal((await ann.play(code, 0, 0)).message, "Your opponent isn't here yet");
  assert.equal((await ann.join(code)).status, 'waiting', 'nobody plays against themselves');
  const others = await Promise.all(['bob', 'cat', 'dan', 'eve'].map((name) => newPlayer(name)));
  const answers = await Promise.all(others.map((p) => p.join(code)));
  assert.equal(answers.filter((a) => a.status === 'playing').length, 1);
  assert.equal(answers.filter((a) => a.message === 'There is no free seat in this match').length, 3);
  const loser = others[answers.findIndex((a) => a.message)];
  const view = await loser.get(code.toLowerCase());
  assert.equal(view.you, null);
  assert.ok(!JSON.stringify(view).includes('@'), 'no email address');
  assert.ok(others.every((p) => !JSON.stringify(view).includes(p.id)), 'no user ids');
});

test('whoever lets the time run out loses', async () => {
  const { code, first, second } = await pairUp();
  await first.play(code, 3, 0);
  assert.ok((await first.get(code)).timeLeft > 85000);
  await timeIsUp(code);
  assert.equal((await second.play(code, 3, 1)).message, 'The game is over', 'too late');
  const { status, winner, reason, moves } = await first.get(code);
  assert.deepEqual([status, winner, reason, moves], ['over', 0, 'time', [3]]);
});

test('giving up, and taking back an invitation', async () => {
  const { code, first, second } = await pairUp();
  assert.deepEqual([(await first.resign(code)).winner, (await second.resign(code)).winner], [1, 1]);
  const { code: other } = await first.create();
  assert.equal((await second.resign(other)).message, 'You are only watching this match');
  assert.equal((await first.resign(other)).reason, 'cancelled');
  assert.equal((await second.join(other)).message, 'There is no free seat in this match');
});

test('any opponent: ten players at once become five matches', async () => {
  const players = await Promise.all(Array.from({ length: 10 }, (_, i) => newPlayer(`p${i}`)));
  await Promise.all(players.map((p) => p.quick()));
  const playing = await Match.find({ status: 'playing' });
  assert.equal(playing.length, 5);
  assert.equal(new Set(playing.flatMap((m) => m.players.map((p) => String(p.user)))).size, 10);
  assert.equal(await Match.countDocuments({ status: 'waiting' }), 0);
});

test('any opponent: not yourself, not another game, and nobody who left', async () => {
  const [ann, bob, cat] = [await newPlayer('ann'), await newPlayer('bob'), await newPlayer('cat')];
  const { code } = await ann.quick();
  assert.equal((await ann.quick()).code, code, 'asking twice is still one match');
  assert.equal((await bob.quick('tic-tac-toe-3d')).status, 'waiting');
  await Lobby.updateOne({ _id: 'connect-four' }, { seenAt: new Date(Date.now() - 60000) });
  assert.equal((await cat.quick()).status, 'waiting', 'ann has been gone for a minute');
  const back = await ann.watch(code); // but she comes back, and cat is there
  let moved = await back.next();
  while (moved.status === 'waiting') moved = await back.next();
  assert.equal(moved.reason, 'moved');
  assert.equal((await cat.get(moved.next)).status, 'playing');
  back.leave();
  await bob.resign((await bob.quick('tic-tac-toe-3d')).code);
  assert.equal((await ann.quick('tic-tac-toe-3d')).status, 'waiting', 'bob took his back');
});

test('the live stream shows every change at once', async () => {
  const { code, first, second } = await pairUp();
  const eve = await newPlayer('eve');
  const streams = await Promise.all([first, second, eve].map((p) => p.watch(code)));
  assert.match(streams[0].type, /text\/event-stream/);
  assert.deepEqual((await Promise.all(streams.map((s) => s.next()))).map((m) => m.you), [0, 1, null]);
  await first.play(code, 4, 0);
  for (const s of streams) assert.deepEqual((await s.next()).moves, [4]);
  await second.resign(code);
  for (const s of streams) assert.equal((await s.next()).reason, 'resigned');
  streams.forEach((s) => s.leave());
  for (let i = 0; i < 50 && watchers.size; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(watchers.size, 0, 'nothing is left behind');
});

test('the live stream ends the match when the time is up, without anybody asking', async () => {
  const { code, first } = await pairUp();
  await Match.updateOne({ code }, { moveBy: new Date(Date.now() + 100) });
  const stream = await first.watch(code);
  assert.equal((await stream.next()).status, 'playing');
  const end = await stream.next();
  assert.deepEqual([end.status, end.reason, end.winner], ['over', 'time', 1]);
  stream.leave();
});

test('the live stream needs a login, a match, and not too many tabs', async () => {
  const { code, first } = await pairUp();
  assert.equal((await fetch(`${base}/${code}/events`)).status, 401);
  for (let i = 0; i < 10; i++) assert.equal((await first.watch('NOSUCHXX')).status, 404);
  const tabs = await Promise.all(Array.from({ length: 7 }, () => first.watch(code)));
  assert.deepEqual(tabs.map((t) => t.status).sort(), [200, 200, 200, 200, 200, 200, 429]);
  tabs.forEach((t) => t.leave?.());

  const guest = await newPlayer('guest', { expiresIn: 1 });
  const stream = await guest.watch(code);
  await stream.next();
  await new Promise((r) => setTimeout(r, 1100));
  await first.play(code, 1, 0);
  assert.equal(await stream.next(), null, 'closed when the login expired');
});

test('a rematch: seats swapped, one match even if both ask at once, and nobody else gets in', async () => {
  const { code, first, second } = await pairUp();
  assert.equal((await first.rematch(code)).message, "This game isn't over yet");
  await first.resign(code);
  const [a, b] = await Promise.all([first.rematch(code), second.rematch(code)]);
  assert.equal(a.code, b.code);
  assert.deepEqual([a.you, b.you], [1, 0]);
  assert.equal((await first.get(a.code)).status, 'playing');

  await first.resign(a.code);
  const { code: third } = await second.rematch(a.code);
  assert.equal((await first.get(a.code)).next, third, 'the other player can see the offer');
  const eve = await newPlayer('eve');
  assert.equal((await eve.join(third)).message, 'There is no free seat in this match');
  assert.equal((await first.join(third)).status, 'playing');
});

test('only games for two, and only real ones', async () => {
  const ann = await newPlayer('ann');
  for (const game of ['2048', 'nothing', null, { $ne: 1 }]) assert.equal((await ann.create(game)).message, "This game can't be played online");
});
