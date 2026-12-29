// server/models/GameRun.js: one solo game that counts for the leaderboard.
const mongoose = require('mongoose');

const gameRunSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  game: { type: String, required: true },
  seed: { type: Number, required: true },   // chosen by the server: decides everything random in the game
  day: { type: String },                    // only for the game of the day: "2026-12-29"
  status: { type: String, enum: ['active', 'finished', 'refused'], default: 'active' },
  score: { type: Number },                  // worked out by the server
  moves: { type: Number },                  // how many
  startedAt: { type: Date, default: Date.now },
  finishedAt: { type: Date },
  expiresAt: { type: Date }                 // only while active: a game nobody finished is deleted
});

gameRunSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
// One try a day. The database refuses a second one, even if two requests arrive together.
gameRunSchema.index({ user: 1, day: 1 }, { unique: true, partialFilterExpression: { day: { $type: 'string' } } });
gameRunSchema.index({ day: 1, status: 1, score: -1 });
gameRunSchema.index({ game: 1, status: 1, score: -1 });

module.exports = mongoose.model('GameRun', gameRunSchema);
