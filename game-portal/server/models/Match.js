// server/models/Match.js: one online game between two players.
//
// It stores the moves, not the board. The board follows from the moves and the shared rules, so
// the two can never disagree.
const mongoose = require('mongoose');

const playerSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null: a free seat
  name: { type: String, default: null }
}, { _id: false });

const matchSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true }, // the address of the match: whoever has it may join or watch
  game: { type: String, required: true },
  open: { type: Boolean, default: false },              // waits for anybody, see Lobby
  only: { type: mongoose.Schema.Types.ObjectId, default: null }, // a rematch: only this player may join
  players: { type: [playerSchema], required: true },    // two seats. The first one begins.
  moves: { type: [Number], default: [] },
  status: { type: String, enum: ['waiting', 'playing', 'over'], default: 'waiting' },
  winner: { type: Number, default: null },              // a seat, or null for a draw
  reason: { type: String, enum: ['board', 'time', 'resigned', 'cancelled', 'moved'] },
  moveBy: { type: Date },                               // whoever's turn it is loses after this
  next: { type: String, default: null },                // the code of the rematch
  expiresAt: { type: Date, required: true }             // the database deletes it then
}, { timestamps: true });

matchSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
matchSchema.index({ 'players.user': 1, status: 1 });

module.exports = mongoose.model('Match', matchSchema);
