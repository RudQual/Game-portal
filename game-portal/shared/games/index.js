// shared/games/index.js: every line game on the portal. Adding one here adds it to the site.
import { createLineGame } from './lineGame.js';

export const connectFour = createLineGame({
  id: 'connect-four',
  name: 'Connect Four',
  description: 'Drop discs into a column. Four in a row wins, in any direction.',
  size: [7, 6, 1],
  need: 4,
  gravity: true,
  players: ['Red', 'Yellow']
});

export const ticTacToe3D = createLineGame({
  id: 'tic-tac-toe-3d',
  name: '4×4×4 Tic-Tac-Toe',
  description: 'Four layers, 64 cells. Four in a row wins, even straight through the layers.',
  size: [4, 4, 4],
  need: 4,
  gravity: false,
  players: ['Red', 'Yellow']
});

export const games = [connectFour, ticTacToe3D];
export const findGame = (id) => games.find((game) => game.id === id);

/** The board after these moves, from the start. Throws if one of them isn't possible. */
export const stateAfter = (game, moves) => moves.reduce(game.applyMove, game.newGame());
