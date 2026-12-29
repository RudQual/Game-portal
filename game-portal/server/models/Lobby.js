// server/models/Lobby.js: for each game, the one match that is waiting for any opponent.
//
// One place is enough: the second player to arrive always takes it. And because it's a single
// document, the database handles arrivals one after the other, even with several servers.
const mongoose = require('mongoose');

const lobbySchema = new mongoose.Schema({
  _id: { type: String }, // the game
  match: { type: mongoose.Schema.Types.ObjectId, default: null },
  user: { type: mongoose.Schema.Types.ObjectId, default: null },
  seenAt: { type: Date, default: null } // when the waiting player was last connected
});

module.exports = mongoose.model('Lobby', lobbySchema);
