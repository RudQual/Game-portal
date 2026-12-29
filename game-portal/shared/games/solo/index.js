// shared/games/solo/index.js: every game for one player.
//
// They all have the same functions, so one page, one 2D view and one 3D view are enough:
//   newGame(seed)           the same seed always gives the same game
//   legalMoves(state)       an empty list: the game is over
//   applyMove(state, move)  a new state. The old one isn't changed
//   result(state)           { over, won, score }
//   blocks(state)           what to draw: { at: [x, y, z], kind, tall, text }
import { twenty48 } from './twenty48.js';
import { createSnake } from './snake.js';
import { minesweeper } from './minesweeper.js';
import { maze } from './maze.js';
import { lightsOut } from './lightsOut.js';

export const snake = createSnake({
  id: 'snake', name: 'Snake', size: [16, 12, 1], speed: 140,
  description: 'Eat, grow, and don\'t bite yourself.'
});

export const cubeSnake = createSnake({
  id: 'snake-cube', name: 'Cube Snake', size: [7, 7, 7], speed: 420,
  description: 'Snake inside a cube, with six directions instead of four.'
});

export const soloGames = [twenty48, snake, cubeSnake, minesweeper, maze, lightsOut];
export const findSoloGame = (id) => soloGames.find((game) => game.id === id);

const MOST_MOVES = 20_000;

/** Plays a list of moves again from the start. Throws if one of them isn't possible. */
export const replay = (game, seed, moves) => {
  if (moves.length > MOST_MOVES) throw new Error('Too many moves');
  let state = game.newGame(seed);
  for (const move of moves) state = game.applyMove(state, move);
  return state;
};
