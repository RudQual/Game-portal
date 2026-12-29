// server/controllers/matchController.js: online games. The rules are in services/matches.js.
const User = require('../models/User');
const matches = require('../services/matches');
const { watch } = require('../services/live');
const { findGame } = require('../../shared/games/index.js');

const { Refused, viewFor } = matches;
const LOOK_AGAIN = 10 * 1000;
const MAX_STREAMS = 6; // per player: tabs and phones

/** Runs a handler with the player's id and name, and answers with the match as this player may see it. */
const answer = (handler, status = 200) => async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('username');
    if (!user) throw new Refused(401, 'Please log in');
    const me = { id: user.id, name: user.username || 'Player' };
    return res.status(status).json(viewFor(await handler(req, me), me.id));
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    return res.status(error.status).json({ message: error.message });
  }
};

const gameIn = (req) => {
  const game = typeof req.body?.game === 'string' && findGame(req.body.game);
  if (!game) throw new Refused(404, 'This game can\'t be played online');
  return game;
};

// POST /api/matches { game }: a match to invite a friend to
const createMatch = answer((req, me) => matches.create(me, gameIn(req)), 201);
// POST /api/matches/quick { game }: against anybody who also wants to play
const quickMatch = answer((req, me) => matches.findOpponent(me, gameIn(req)));
const getMatch = answer((req) => matches.load(req.params.code));
const joinMatch = answer(async (req, me) => {
  const { _id } = await matches.load(req.params.code);
  const match = await matches.join({ _id }, me);
  if (!match) throw new Refused(409, 'There is no free seat in this match');
  return match;
});
// POST /api/matches/:code/moves { move, seen }
const playMove = answer((req, me) => matches.play(req.params.code, me, req.body?.move, req.body?.seen));
const resignMatch = answer((req, me) => matches.resign(req.params.code, me));
const rematch = answer((req, me) => matches.rematch(req.params.code, me));

const streams = new Map(); // player -> open streams

/**
 * GET /api/matches/:code/events: stays open and sends the match every time it changes
 * (server-sent events). After a lost connection the browser just opens it again: the first message
 * is the whole match, so there is nothing to catch up on.
 */
const streamMatch = async (req, res) => {
  const { code } = req.params;
  const { id, exp } = req.user;
  if ((streams.get(id) || 0) >= MAX_STREAMS) return res.status(429).json({ message: 'This match is open in too many tabs' });
  streams.set(id, (streams.get(id) || 0) + 1);

  let open = true;
  let timer;
  let clock;
  let unwatch = () => {};
  const stop = () => {
    if (!open) return;
    open = false;
    clearInterval(timer);
    clearTimeout(clock);
    unwatch();
    if (streams.get(id) === 1) streams.delete(id);
    else streams.set(id, streams.get(id) - 1);
  };
  res.on('close', stop);

  let sent = '';
  let looking = false;
  let again = false;
  /** One look at a time, so that an older answer can't overtake a newer one. */
  const look = async (beat) => {
    if (looking) { again = true; return; }
    looking = true;
    try {
      do {
        again = false;
        if (exp && Date.now() >= exp * 1000) return res.end(); // the login has expired meanwhile
        const match = await matches.load(code);
        if (beat) await matches.stillWaiting(match, { id, name: seatName(match, id) });
        const view = viewFor(match, id);
        const news = JSON.stringify({ ...view, timeLeft: null });
        if (!open) return undefined;
        if (news !== sent) res.write(`data: ${JSON.stringify(view)}\n\n`);
        else if (beat) res.write(': still here\n\n'); // keeps proxies from closing a quiet connection
        sent = news;
        // Look again when the time of this move is up, so that the match ends for both at once
        clearTimeout(clock);
        if (view.timeLeft !== null) clock = setTimeout(() => look(false), view.timeLeft + matches.GRACE + 50);
      } while (again);
    } catch (error) {
      console.error('Live match:', error.message);
      res.end(); // the browser connects again
    } finally {
      looking = false;
    }
    return undefined;
  };

  try {
    await matches.load(code); // so that a wrong code is still an ordinary 404
  } catch (error) {
    stop();
    if (!(error instanceof Refused)) throw error;
    return res.status(error.status).json({ message: error.message });
  }
  if (!open) return undefined; // the browser has left already
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
  unwatch = watch(code.toUpperCase(), () => look(false));
  timer = setInterval(() => look(true), LOOK_AGAIN);
  await look(true);
  return undefined;
};

const seatName = (match, id) => match.players.find((p) => String(p.user) === String(id))?.name;

module.exports = { createMatch, quickMatch, getMatch, joinMatch, playMove, resignMatch, rematch, streamMatch };
