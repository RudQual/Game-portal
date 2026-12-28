// shared/games/solo/twenty48.js: slide tiles, equal ones merge.
//
// All four directions are the same work: read the four tiles of a row in the direction they
// slide, merge them, and write them back. Only the order of reading differs.
import { pick } from '../../random.js';

const SIZE = 4;
const MOVES = { L: 'left', R: 'right', U: 'up', D: 'down' };

/** The cells of row or column `n`, starting at the side the tiles slide to. */
const cellsOf = (move, n) => Array.from({ length: SIZE }, (_, i) => {
  const at = move === 'R' || move === 'D' ? SIZE - 1 - i : i;
  return move === 'L' || move === 'R' ? n * SIZE + at : at * SIZE + n;
});

/** [2, 0, 2, 4] becomes [4, 4, 0, 0]: a tile merges once per move, nearest to the side first. */
export const slide = (tiles) => {
  const waiting = tiles.filter(Boolean);
  const row = [];
  let points = 0;
  while (waiting.length) {
    const tile = waiting.shift();
    if (tile === waiting[0]) {
      waiting.shift();
      row.push(tile * 2);
      points += tile * 2;
    } else row.push(tile);
  }
  while (row.length < tiles.length) row.push(0);
  return [row, points];
};

/** A new tile in a random empty cell: a 2, or a 4 one time in ten. */
const addTile = (board, seed) => {
  const empty = board.flatMap((tile, cell) => (tile ? [] : [cell]));
  const [place, next] = pick(seed, empty.length);
  const [ten, after] = pick(next, 10);
  const result = [...board];
  result[empty[place]] = ten === 0 ? 4 : 2;
  return { board: result, seed: after, added: empty[place] };
};

const slideAll = (board, move) => {
  const result = [...board];
  let points = 0;
  for (let n = 0; n < SIZE; n++) {
    const cells = cellsOf(move, n);
    const [row, earned] = slide(cells.map((cell) => board[cell]));
    cells.forEach((cell, i) => { result[cell] = row[i]; });
    points += earned;
  }
  return { board: result, points, changed: result.some((tile, cell) => tile !== board[cell]) };
};

const legalMoves = (state) => Object.keys(MOVES).filter((move) => slideAll(state.board, move).changed);

export const twenty48 = {
  id: '2048',
  name: '2048',
  description: 'Slide the tiles. Two equal ones become one. How far do you get?',
  size: [SIZE, SIZE, 1],
  moves: MOVES,
  ranked: true,

  newGame: (seed) => {
    const first = addTile(Array(SIZE * SIZE).fill(0), seed >>> 0);
    return { ...addTile(first.board, first.seed), points: 0 };
  },

  legalMoves,

  applyMove: (state, move) => {
    if (!Object.hasOwn(MOVES, move)) throw new Error(`Illegal move: ${move}`);
    const { board, points, changed } = slideAll(state.board, move);
    if (!changed) throw new Error(`Illegal move: ${move}`);
    return { ...addTile(board, state.seed), points: state.points + points };
  },

  result: (state) => ({ over: legalMoves(state).length === 0, won: state.board.some((tile) => tile >= 2048), score: state.points }),

  status: (state) => `${state.points} points, biggest tile ${Math.max(...state.board)}`,

  blocks: (state) => state.board.flatMap((tile, cell) => (tile ? [{
    at: [cell % SIZE, Math.floor(cell / SIZE), 0],
    kind: `tile-${Math.min(tile, 2048)}`,
    text: String(tile),
    tall: Math.log2(tile) * 0.18, // each step up is twice the value, and one step higher
    fresh: cell === state.added
  }] : []))
};
