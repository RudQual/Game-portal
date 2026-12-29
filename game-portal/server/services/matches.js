// server/services/matches.js: online games. The server is the referee: a browser only says which
// move it wants, and the server decides whether that player may make it.
//
// Every change is one database update that also names the state it expects, for example "still
// playing, and exactly 5 moves so far". Of two requests that arrive together, one finds that state
// and the other finds nothing. No locks are needed, and it works with several servers.
const crypto = require('crypto');
const mongoose = require('mongoose');
const Match = require('../models/Match');
const Lobby = require('../models/Lobby');
const { findGame, stateAfter } = require('../../shared/games/index.js');
const { notify } = require('./live');

const SECOND = 1000;
const DAY = 24 * 60 * 60 * SECOND;
const MOVE_TIME = 90 * SECOND;
const GRACE = 1 * SECOND;       // a move sent in the last moment may take this long to arrive
const LOBBY_FRESH = 30 * SECOND; // the stream of a waiting player says "still here" every 10 seconds
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // without the ones that look alike

const newCode = () => Array.from({ length: 8 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
const same = (a, b) => a != null && b != null && String(a) === String(b);
const seatOf = (match, userId) => match.players.findIndex((p) => same(p.user, userId));
const turnOf = (match) => match.moves.length % 2;
const inDays = (days) => new Date(Date.now() + days * DAY);

/** A sentence for the player, with the HTTP status that fits. */
class Refused extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Runs an update and tells everybody who watches this match. Null if the match had changed. */
const change = async (filter, update) => {
  const match = await Match.findOneAndUpdate(filter, update, { returnDocument: 'after' });
  if (match) notify(match.code);
  return match;
};

/** What a browser may know. `you` is a seat, or null for somebody who only watches. */
const viewFor = (match, userId) => {
  const seat = seatOf(match, userId);
  return {
    code: match.code, game: match.game, status: match.status, moves: match.moves,
    players: match.players.map((p) => p.name),
    you: seat === -1 ? null : seat,
    open: match.open, winner: match.winner, reason: match.reason ?? null, next: match.next,
    // Not the time itself: the clock of the browser may be wrong
    timeLeft: match.status === 'playing' ? Math.max(0, match.moveBy - Date.now()) : null
  };
};

const create = async (me, game, { open = false, only = null, seat = crypto.randomInt(2) } = {}) => {
  const players = [{}, {}];
  players[seat] = { user: me.id, name: me.name };
  for (let attempt = 1; ; attempt++) {
    try {
      return await Match.create({ code: newCode(), game: game.id, open, only, players, expiresAt: inDays(1) });
    } catch (error) {
      if (error.code !== 11000 || attempt === 3) throw error; // 11000: this code exists already
    }
  }
};

/** Takes the free seat. Null if there is none (any more). Joining twice changes nothing. */
const join = async (filter, me) => {
  const match = await Match.findOne(filter);
  if (!match || seatOf(match, me.id) !== -1) return match;
  const seat = match.players.findIndex((p) => !p.user);
  if (seat === -1 || match.status !== 'waiting' || (match.only && !same(match.only, me.id))) return null;
  return change(
    { _id: match._id, status: 'waiting', [`players.${seat}.user`]: null },
    { $set: { [`players.${seat}`]: { user: me.id, name: me.name }, status: 'playing', moveBy: new Date(Date.now() + MOVE_TIME), expiresAt: inDays(30) } }
  );
};

/**
 * Puts a waiting match into the lobby, or takes out the one that is there. Which of the two is
 * decided inside the database, in one step.
 * @returns the id of the match to join, or null: this one is waiting now
 */
const visitLobby = async (match, me) => {
  const now = new Date();
  const userId = new mongoose.Types.ObjectId(String(me.id));
  const someone = { $and: [
    { $ne: [{ $ifNull: ['$match', null] }, null] },
    { $ne: ['$user', userId] },
    { $gt: ['$seenAt', new Date(now - LOBBY_FRESH)] }
  ] };
  const enter = (value) => ({ $cond: [someone, null, value] });
  const before = await Lobby.collection.findOneAndUpdate({ _id: match.game },
    [{ $set: { match: enter(match._id), user: enter(userId), seenAt: enter(now) } }],
    { upsert: true, returnDocument: 'before' });
  const found = before && before.match && !same(before.user, userId) && before.seenAt > now - LOBBY_FRESH;
  return found ? before.match : null;
};

/** One try to find an opponent for a waiting match. Returns the match that this player is in now. */
const pair = async (mine, me) => {
  const other = await visitLobby(mine, me);
  if (!other) return mine;
  const joined = await join({ _id: other }, me);
  if (!joined) return null; // cancelled a moment ago
  // Another tab may still show the match that isn't needed now. It moves on to the new one.
  await change({ _id: mine._id, status: 'waiting' }, { $set: { status: 'over', reason: 'moved', next: joined.code } });
  return joined;
};

const findOpponent = async (me, game) => {
  const waiting = await Match.findOne({ 'players.user': me.id, status: 'waiting', game: game.id, open: true });
  const mine = waiting || await create(me, game, { open: true });
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const match = await pair(mine, me);
      if (match) return match;
    } catch (error) {
      if (error.code !== 11000) throw error; // two first visitors ever: the second one tries again
    }
  }
  return mine;
};

/** Called while a player waits in the lobby: "still here", or back into it after a longer pause. */
const stillWaiting = async (match, me) => {
  if (!match.open || match.status !== 'waiting' || seatOf(match, me.id) === -1) return;
  const { matchedCount } = await Lobby.updateOne({ _id: match.game, match: match._id }, { $set: { seenAt: new Date() } });
  if (!matchedCount) await pair(match, me);
};

/** Ends a match in which somebody let the time run out. Nobody has to be watching the clock. */
const settleTime = async (match) => {
  if (match.status !== 'playing' || Date.now() <= match.moveBy.getTime() + GRACE) return match;
  const ended = await change(
    { _id: match._id, status: 'playing', moves: { $size: match.moves.length } },
    { $set: { status: 'over', reason: 'time', winner: 1 - turnOf(match) } }
  );
  return ended || Match.findById(match._id);
};

const load = async (code) => {
  const match = typeof code === 'string' && await Match.findOne({ code: code.toUpperCase() });
  if (!match) throw new Refused(404, 'There is no such match');
  return settleTime(match);
};

const loadAsPlayer = async (code, me) => {
  const match = await load(code);
  const seat = seatOf(match, me.id);
  if (seat === -1) throw new Refused(403, 'You are only watching this match');
  return { match, seat };
};

/**
 * @param seen how many moves the player saw. A browser that didn't get an answer sends the same
 *             move again, and with `seen` the server can tell a repetition from a second move.
 */
const play = async (code, me, move, seen) => {
  if (!Number.isInteger(move) || !Number.isInteger(seen)) throw new Refused(400, 'This is not a move');
  const { match, seat } = await loadAsPlayer(code, me);
  if (match.moves[seen] === move && seen % 2 === seat) return match; // this one arrived before
  if (match.status !== 'playing') throw new Refused(409, match.status === 'over' ? 'The game is over' : 'Your opponent isn\'t here yet');
  if (seen !== match.moves.length) throw new Refused(409, 'The board has changed');
  if (turnOf(match) !== seat) throw new Refused(409, 'It isn\'t your turn');

  const game = findGame(match.game);
  const state = stateAfter(game, match.moves);
  if (!game.legalMoves(state).includes(move)) throw new Refused(400, 'This move isn\'t possible');
  const { over, winner } = game.result(game.applyMove(state, move));

  const saved = await change(
    { _id: match._id, status: 'playing', moves: { $size: seen } },
    { $push: { moves: move }, $set: over ? { status: 'over', reason: 'board', winner } : { moveBy: new Date(Date.now() + MOVE_TIME) } }
  );
  if (saved) return saved;
  // Something else was faster: the same move sent twice, another tab, or the clock
  const now = await Match.findById(match._id);
  if (now.moves[seen] === move) return now;
  throw new Refused(409, 'The board has changed');
};

const resign = async (code, me) => {
  const { match, seat } = await loadAsPlayer(code, me);
  if (match.status === 'over') return match;
  const waiting = match.status === 'waiting';
  const ended = await change({ _id: match._id, status: match.status },
    { $set: { status: 'over', reason: waiting ? 'cancelled' : 'resigned', winner: waiting ? null : 1 - seat } });
  if (waiting) await Lobby.updateOne({ _id: match.game, match: match._id }, { $set: { match: null } });
  if (!ended) throw new Refused(409, 'The board has changed'); // somebody joined at this moment
  return ended;
};

/** The same two players with the seats swapped. Whoever asks second joins the first one's match. */
const rematch = async (code, me) => {
  const { match, seat } = await loadAsPlayer(code, me);
  const opponent = match.players[1 - seat].user;
  if (match.status !== 'over' || !opponent) throw new Refused(409, 'This game isn\'t over yet');
  let next = match.next;
  if (!next) {
    const mine = await create(me, findGame(match.game), { only: opponent, seat: 1 - seat });
    if (await change({ _id: match._id, next: null }, { $set: { next: mine.code } })) return mine;
    await Match.deleteOne({ _id: mine._id }); // the other player asked at the same moment
    next = (await Match.findById(match._id)).next;
  }
  const joined = await join({ code: next }, me);
  if (!joined) throw new Refused(409, 'The rematch was cancelled');
  return joined;
};

module.exports = { Refused, viewFor, create, join, findOpponent, stillWaiting, load, play, resign, rematch, MOVE_TIME, GRACE };
