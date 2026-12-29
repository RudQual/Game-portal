// server/services/daily.js: the game of the day. Everybody gets the same one, with the same seed.
const crypto = require('crypto');
const { JWT_SECRET } = require('../config/env');

const GAMES = ['2048', 'snake', 'snake-cube']; // one after the other
const DAY = 24 * 60 * 60 * 1000;

/** "2026-12-29". In UTC, so the day changes at the same moment for everybody. */
const dayOf = (date) => date.toISOString().slice(0, 10);
const startOf = (day) => Date.parse(`${day}T00:00:00Z`);

const gameOf = (day) => GAMES[(startOf(day) / DAY) % GAMES.length];
const endOf = (day) => new Date(startOf(day) + DAY);

/**
 * The seed isn't stored anywhere: it's worked out from the day and a secret (HMAC).
 * Without the secret, nobody can work out tomorrow's seed and practise with it.
 */
const seedOf = (day) => crypto.createHmac('sha256', JWT_SECRET).update(`daily-game:${day}`).digest().readUInt32BE(0);

/** Days in a row up to today. Today may still be missing: the streak only ends when a day is over. */
const streakOf = (days, today) => {
  const played = new Set(days);
  let time = startOf(today);
  if (!played.has(today)) time -= DAY;
  let streak = 0;
  while (played.has(dayOf(new Date(time)))) { streak++; time -= DAY; }
  return streak;
};

module.exports = { dayOf, gameOf, endOf, seedOf, streakOf };
