// server/services/replay.js: works out the score of a finished game.
//
// The browser never says "I have 5,000 points". It says which moves it made, and the server plays
// the same moves with the same rules (shared/) and the same seed. A made-up score is impossible.
//
// What this can't see: a program that plays well. It makes real moves too.
const { findSoloGame, replay } = require('../../shared/games/solo/index.js');

const FASTEST_MOVE = 25; // ms. Nobody presses keys faster for a whole game

/** @returns { score, moves } or { refused: why } */
const checkRun = ({ game: id, seed, moves, elapsed }) => {
  const game = findSoloGame(id);
  if (typeof moves !== 'string' || !moves) return { refused: 'No moves' };

  // Snake moves by itself, one step per tick. More steps than ticks means the clock was changed.
  const needed = moves.length * (game.speed ? game.speed * 0.9 : FASTEST_MOVE);
  if (elapsed < needed) return { refused: 'Faster than the game can be played' };

  let state;
  try {
    state = replay(game, seed, moves);
  } catch {
    return { refused: 'These moves are not possible' };
  }
  const { over, score } = game.result(state);
  return over ? { score, moves: moves.length } : { refused: 'The game is not over' };
};

module.exports = { checkRun, findSoloGame };
