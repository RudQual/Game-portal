// shared/scripts/tournament.js: lets the bots play each other, to know which one is better.
//
//   npm run tournament                       200 Connect Four games per pair
//   npm run tournament -- 40 tic-tac-toe-3d  another number of games, another game
//   npm run tournament -- 40 connect-four levels   the bots of the website (slow)
import { findGame } from '../games/index.js';
import { minimax } from '../bots/minimax.js';
import { mcts } from '../bots/mcts.js';
import { bots } from '../bots/index.js';
import { randomFrom } from '../random.js';

const count = Number(process.argv[2]) || 200;
const game = findGame(process.argv[3] || 'connect-four');

const players = process.argv[4] === 'levels' ? Object.fromEntries(bots.map((bot) => [bot.name, (state, seed) => bot.think(game, state, seed)])) : {
  'random moves': (state, seed) => { const m = game.legalMoves(state); return { move: m[Math.floor(randomFrom(seed)() * m.length)] }; },
  'minimax, 2 ahead': (state) => minimax(game, state, { depth: 2 }),
  'minimax, 4 ahead': (state) => minimax(game, state, { depth: 4 }),
  'MCTS, 100 games': (state, seed) => mcts(game, state, { games: 100, seed }),
  'MCTS, 1000 games': (state, seed) => mcts(game, state, { games: 1000, seed })
};

/** The range that holds the true value 95 times out of 100 (Wilson). 200 games are not certainty. */
const range = (won, n) => {
  const [z, p] = [1.96, won / n];
  const middle = (p + z * z / (2 * n)) / (1 + z * z / n);
  const half = (z / (1 + z * z / n)) * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return `${Math.round((middle - half) * 100)}-${Math.round((middle + half) * 100)}%`;
};

const OPENING = 4; // random moves. In Connect Four that gives about 2,400 different starts
const spent = {};
const match = (a, b) => {
  const points = { [a]: 0, [b]: 0, draw: 0 };
  for (let n = 0; n < count; n++) {
    // Each opening is played twice with sides swapped, because the first player has an advantage.
    // Without random openings, two bots without luck would play the same game 200 times.
    const random = randomFrom(1000 + (n >> 1));
    const seats = n % 2 ? [b, a] : [a, b];
    let state = game.newGame();
    for (let i = 0; i < OPENING; i++) { // too short for anybody to have won
      const moves = game.legalMoves(state);
      state = game.applyMove(state, moves[Math.floor(random() * moves.length)]);
    }
    for (let turn = 0; !game.result(state).over; turn++) {
      const name = seats[state.turn];
      const start = performance.now();
      const { move } = players[name](state, n * 100 + turn);
      const s = (spent[name] ||= { ms: 0, moves: 0 });
      s.ms += performance.now() - start;
      s.moves++;
      state = game.applyMove(state, move);
    }
    points[state.winner === null ? 'draw' : seats[state.winner]]++;
  }
  return points;
};

console.log(`${game.name}, ${count} games per pair, sides swapped\n`);
const names = Object.keys(players);
const only = process.argv[5]; // one pair, like 1-3, so that pairs can run side by side
for (let i = 0; i < names.length; i++) {
  for (let j = i + 1; j < names.length; j++) {
    if (only && only !== `${i}-${j}`) continue;
    const [weak, strong] = [names[i], names[j]];
    const points = match(weak, strong);
    console.log(`${strong.padEnd(17)} beats ${weak.padEnd(17)} ${String(points[strong]).padStart(3)} times, loses ${String(points[weak]).padStart(3)}, draws ${String(points.draw).padStart(2)}   wins ${range(points[strong], count)}`);
  }
}
console.log('\nTime per move:');
for (const [name, s] of Object.entries(spent)) console.log(`  ${name.padEnd(17)} ${(s.ms / s.moves).toFixed(1)} ms`);
