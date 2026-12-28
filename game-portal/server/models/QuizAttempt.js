// server/models/QuizAttempt.js: one play-through of the quiz, kept on the server.
const mongoose = require('mongoose');

const quizAttemptSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  questions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'QuizQuestion' }],
  index: { type: Number, default: 0 },          // which question the player is on
  score: { type: Number, default: 0 },
  streak: { type: Number, default: 0 },
  usedHint: { type: Boolean, default: false },  // for the current question only
  target: { type: Number, required: true },     // reaching this score hits the daily limit
  status: { type: String, enum: ['active', 'finished'], default: 'active' },
  endReason: { type: String, enum: ['completed', 'limit', 'time', 'quit'] },
  expiresAt: { type: Date, required: true },
  finishedAt: { type: Date }
}, { timestamps: true });

// A player can have only one active attempt, even if two "start" requests arrive together
quizAttemptSchema.index({ user: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });
quizAttemptSchema.index({ user: 1, finishedAt: -1 });

module.exports = mongoose.model('QuizAttempt', quizAttemptSchema);
