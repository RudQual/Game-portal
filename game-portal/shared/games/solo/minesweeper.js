// shared/games/solo/minesweeper.js: open every cell without a mine.
//
// A move is a letter and a cell: "o12" opens cell 12, "f12" sets or removes a flag.
import { randomFrom, shuffle } from '../../random.js';

const WIDTH = 10;
const HEIGHT = 10;
const MINES = 15;
const CELLS = WIDTH * HEIGHT;

const neighbours = Array.from({ length: CELLS }, (_, cell) => {
  const [x, y] = [cell % WIDTH, Math.floor(cell / WIDTH)];
  const around = [];
  for (let ny = Math.max(0, y - 1); ny <= Math.min(HEIGHT - 1, y + 1); ny++) {
    for (let nx = Math.max(0, x - 1); nx <= Math.min(WIDTH - 1, x + 1); nx++) {
      if (nx !== x || ny !== y) around.push(nx + ny * WIDTH);
    }
  }
  return around;
});

/** Mines are placed after the first click, never on it or next to it: losing at once is no fun. */
const placeMines = (seed, first) => {
  const free = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => cell !== first && !neighbours[first].includes(cell));
  return shuffle(free, randomFrom(seed)).slice(0, MINES);
};

const minesAround = (mines, cell) => neighbours[cell].filter((n) => mines.includes(n)).length;

/**
 * Flood fill: a cell without mines around it opens its neighbours, those open theirs, and so on.
 * The list of cells still to look at replaces recursion, which could run out of stack on big boards.
 */
const flood = (state, start) => {
  const open = new Set(state.open);
  const todo = [start];
  while (todo.length) {
    const cell = todo.pop();
    if (open.has(cell) || state.flags.includes(cell)) continue;
    open.add(cell);
    if (minesAround(state.mines, cell) === 0) todo.push(...neighbours[cell]);
  }
  return [...open];
};

const cleared = (state) => state.open.length === CELLS - MINES;

const legalMoves = (state) => {
  if (state.exploded !== null || cleared(state)) return [];
  const closed = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => !state.open.includes(cell));
  return closed.flatMap((cell) => (state.flags.includes(cell) ? [`f${cell}`] : [`o${cell}`, `f${cell}`]));
};

export const minesweeper = {
  id: 'minesweeper',
  name: 'Minesweeper',
  description: `${MINES} mines are hidden. A number says how many are around it.`,
  size: [WIDTH, HEIGHT, 1],
  // Not on the leaderboard: the seed gives the mines away, and the browser has to know the seed
  ranked: false,
  flags: true,

  newGame: (seed) => ({ seed: seed >>> 0, mines: null, open: [], flags: [], exploded: null }),

  legalMoves,

  applyMove: (state, move) => {
    if (!legalMoves(state).includes(move)) throw new Error(`Illegal move: ${move}`);
    const cell = Number(move.slice(1));
    if (move[0] === 'f') {
      return { ...state, flags: state.flags.includes(cell) ? state.flags.filter((f) => f !== cell) : [...state.flags, cell] };
    }
    const mines = state.mines || placeMines(state.seed, cell);
    if (mines.includes(cell)) return { ...state, exploded: cell };
    return { ...state, mines, open: flood({ ...state, mines }, cell) };
  },

  result: (state) => ({ over: state.exploded !== null || cleared(state), won: cleared(state), score: state.open.length }),

  status: (state) => `${MINES - state.flags.length} mines left to find`,

  /** What a click on a cell means. `other`: a right click or a long press. */
  moveAt: ([x, y], other) => `${other ? 'f' : 'o'}${x + y * WIDTH}`,

  blocks: (state) => {
    const over = state.exploded !== null;
    return Array.from({ length: CELLS }, (_, cell) => {
      const at = [cell % WIDTH, Math.floor(cell / WIDTH), 0];
      if (state.open.includes(cell)) {
        const count = minesAround(state.mines, cell);
        return { at, kind: `count-${count}`, text: count ? String(count) : '', tall: 0.1 };
      }
      if (over && state.mines.includes(cell)) return { at, kind: cell === state.exploded ? 'exploded' : 'mine', text: '✱', tall: 0.3 };
      return { at, kind: 'closed', text: state.flags.includes(cell) ? '⚑' : '', tall: 0.45 };
    });
  }
};
