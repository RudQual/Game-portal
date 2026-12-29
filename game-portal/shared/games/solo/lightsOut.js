// shared/games/solo/lightsOut.js: pressing a lamp switches it and its neighbours. Turn them all off.
//
// Two facts make this a maths problem and not a guessing game: pressing a lamp twice does nothing,
// and the order doesn't matter. So a solution is just a list of lamps, each pressed or not.
//
// Every lamp gives one equation: "the presses around me must add up to 1 if I'm on, and to 0 if I'm
// off", where 1 + 1 = 0. That's 25 equations with 25 unknowns, solved like in school: use one
// equation to remove an unknown from all others, until each one is alone (Gaussian elimination).
import { randomFrom } from '../../random.js';

const SIZE = 5;
const CELLS = SIZE * SIZE;
const EASIEST = 6; // presses a new game needs at least

const all = Array.from({ length: CELLS }, (_, cell) => cell);

/** A lamp and its neighbours, as bits: bit 7 stands for lamp 7. */
const switches = all.map((cell) => {
  const [x, y] = [cell % SIZE, Math.floor(cell / SIZE)];
  return [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]
    .filter(([dx, dy]) => x + dx >= 0 && x + dx < SIZE && y + dy >= 0 && y + dy < SIZE)
    .reduce((bits, [dx, dy]) => bits | (1 << (cell + dx + dy * SIZE)), 0);
});

const press = (lamps, cells) => cells.reduce((bits, cell) => bits ^ switches[cell], lamps);
const cellsOf = (bits) => all.filter((cell) => bits & (1 << cell));

/**
 * The shortest list of lamps to press, or null if these lamps can't all be turned off.
 * An equation is one number: bits 0 to 24 are the unknowns, bit 25 is the result.
 */
export const solve = (lamps) => {
  const rows = all.map((cell) => switches[cell] | (lamps & (1 << cell) ? 1 << CELLS : 0));
  const pivots = []; // pivots[i]: the unknown that only row i still has
  for (const unknown of all) {
    const found = rows.findIndex((row, i) => i >= pivots.length && row & (1 << unknown));
    if (found === -1) continue; // no equation decides this one: it's free
    const at = pivots.length;
    [rows[at], rows[found]] = [rows[found], rows[at]];
    rows.forEach((row, i) => { if (i !== at && row & (1 << unknown)) rows[i] ^= rows[at]; }); // xor: adding with 1 + 1 = 0
    pivots.push(unknown);
  }
  if (rows.slice(pivots.length).some(Boolean)) return null; // an equation that says 0 = 1

  // Free unknowns can be 0 or 1. On this board there are two, so four solutions: take the shortest.
  const free = all.filter((cell) => !pivots.includes(cell));
  let best = null;
  for (let choice = 0; choice < 2 ** free.length; choice++) {
    const chosen = free.filter((_, i) => choice & (1 << i)).reduce((bits, cell) => bits | (1 << cell), 0);
    const cells = pivots.filter((_, i) => {
      const others = cellsOf(rows[i] & chosen).length;
      return ((rows[i] >>> CELLS) + others) % 2;
    }).concat(cellsOf(chosen));
    if (!best || cells.length < best.length) best = cells;
  }
  return best.sort((a, b) => a - b);
};

const legalMoves = (state) => (state.lamps ? all.map((cell) => `p${cell}`) : []);

export const lightsOut = {
  id: 'lights-out',
  name: 'Lights Out',
  description: 'Pressing a lamp also switches the ones next to it. Turn them all off.',
  size: [SIZE, SIZE, 1],
  ranked: false, // the browser can work out the solution
  hintName: 'solution',

  /** Starts with all lamps off and presses some, so there's always a way back. */
  newGame: (seed) => {
    const random = randomFrom(seed);
    let lamps;
    let shortest;
    do {
      lamps = press(0, all.filter(() => random() < 0.5));
      shortest = solve(lamps).length;
    } while (shortest < EASIEST);
    return { lamps, presses: 0, shortest };
  },

  legalMoves,

  applyMove: (state, move) => {
    if (!legalMoves(state).includes(move)) throw new Error(`Illegal move: ${move}`);
    return { ...state, lamps: press(state.lamps, [Number(move.slice(1))]), presses: state.presses + 1 };
  },

  result: (state) => ({ over: !state.lamps, won: !state.lamps, score: state.lamps ? 0 : Math.round((100 * state.shortest) / state.presses) }),

  status: (state) => (state.lamps
    ? `${state.presses} pressed, ${cellsOf(state.lamps).length} still on`
    : `Done with ${state.presses}. The best possible was ${state.shortest}`),

  moveAt: ([x, y]) => `p${x + y * SIZE}`,

  hint: (state) => {
    const cells = solve(state.lamps);
    return { cells, text: `Press the ${cells.length} lamps with a dot, in any order. No shorter way exists.` };
  },

  blocks: (state, hint) => all.map((cell) => {
    const on = Boolean(state.lamps & (1 << cell));
    return {
      at: [cell % SIZE, Math.floor(cell / SIZE), 0],
      kind: on ? 'lamp-on' : 'lamp-off', tall: on ? 0.45 : 0.15,
      text: hint?.cells.includes(cell) ? '●' : ''
    };
  })
};
