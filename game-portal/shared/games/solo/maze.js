// shared/games/solo/maze.js: a random maze, and two ways to find the shortest path through it.
import { randomFrom, shuffle } from '../../random.js';

const SIZE = 21; // odd: rooms are at odd places, with a wall or an opening between them
const START = [1, 1];
const EXIT = [SIZE - 2, SIZE - 2];
const STEPS = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] };

const indexOf = (x, y) => x + y * SIZE;
const positionOf = (cell) => [cell % SIZE, Math.floor(cell / SIZE)];

/**
 * Digs a maze: walk into a random room nobody has been in, and knock down the wall between.
 * No such room left? Go back one step. (Depth-first search, with a list as its memory.)
 */
export const buildMaze = (seed) => {
  const random = randomFrom(seed);
  const walls = Array(SIZE * SIZE).fill(true);
  const path = [START];
  walls[indexOf(...START)] = false;
  while (path.length) {
    const [x, y] = path.at(-1);
    const next = shuffle(Object.values(STEPS), random)
      .map(([dx, dy]) => [x + dx * 2, y + dy * 2, x + dx, y + dy])
      .find(([nx, ny]) => nx > 0 && ny > 0 && nx < SIZE && ny < SIZE && walls[indexOf(nx, ny)]);
    if (!next) { path.pop(); continue; }
    const [nx, ny, wx, wy] = next;
    walls[indexOf(wx, wy)] = false;
    walls[indexOf(nx, ny)] = false;
    path.push([nx, ny]);
  }
  // A maze dug like this has exactly one way to every room. A few extra openings make it a choice.
  for (let n = 0; n < SIZE; n++) {
    const [x, y] = [1 + Math.floor(random() * (SIZE - 2)), 1 + Math.floor(random() * (SIZE - 2))];
    if (x % 2 !== y % 2) walls[indexOf(x, y)] = false;
  }
  return walls;
};

/**
 * The shortest path from one cell to another, or null. Always looks next at the cell with the
 * lowest cost so far + `guess` of what is still to come.
 *
 * With a guess of 0 it spreads out evenly in all directions (breadth-first search). With the
 * distance as the crow flies it heads for the exit first: that's A*. As long as the guess is
 * never too high, both find a shortest path. A* only looks at fewer cells.
 */
export const findPath = (walls, from, to, guess = (x, y, [tx, ty]) => Math.abs(tx - x) + Math.abs(ty - y)) => {
  const goal = indexOf(...to);
  const cost = new Map([[indexOf(...from), 0]]);
  const cameFrom = new Map();
  const done = [];
  // Costs are small whole numbers, so cells wait in one list per cost. That does the work of a heap.
  const waiting = [];
  const wait = (cell, total) => { (waiting[total] ||= []).push(cell); };
  wait(indexOf(...from), guess(...from, to));

  const finished = new Set();
  for (let total = 0; total < waiting.length; total++) {
    while (waiting[total]?.length) {
      const cell = waiting[total].pop();
      if (finished.has(cell)) continue; // a shorter way here was found in the meantime
      finished.add(cell);
      done.push(cell);
      if (cell === goal) {
        const path = [cell];
        while (cameFrom.has(path[0])) path.unshift(cameFrom.get(path[0]));
        return { path, looked: done };
      }
      const [x, y] = positionOf(cell);
      for (const [dx, dy] of Object.values(STEPS)) {
        const next = indexOf(x + dx, y + dy);
        const newCost = cost.get(cell) + 1;
        if (walls[next] || newCost >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, newCost);
        cameFrom.set(next, cell);
        wait(next, newCost + guess(x + dx, y + dy, to));
      }
    }
  }
  return null;
};

/** Breadth-first search is the same search without a guess. */
export const breadthFirst = (walls, from, to) => findPath(walls, from, to, () => 0);

export const maze = {
  id: 'maze',
  name: 'Maze',
  description: 'Find the way out. Then see what A* thinks of your route.',
  size: [SIZE, SIZE, 1],
  moves: { L: 'left', R: 'right', U: 'up', D: 'down' },
  ranked: false,
  hintName: 'path',

  newGame: (seed) => {
    const walls = buildMaze(seed >>> 0);
    return { walls, at: indexOf(...START), steps: 0, seen: [indexOf(...START)], shortest: findPath(walls, START, EXIT).path.length - 1 };
  },

  legalMoves: (state) => {
    if (state.at === indexOf(...EXIT)) return [];
    const [x, y] = positionOf(state.at);
    return Object.keys(STEPS).filter((move) => !state.walls[indexOf(x + STEPS[move][0], y + STEPS[move][1])]);
  },

  applyMove: (state, move) => {
    if (!maze.legalMoves(state).includes(move)) throw new Error(`Illegal move: ${move}`);
    const [x, y] = positionOf(state.at);
    const at = indexOf(x + STEPS[move][0], y + STEPS[move][1]);
    return { ...state, at, steps: state.steps + 1, seen: state.seen.includes(at) ? state.seen : [...state.seen, at] };
  },

  /** 100 for a shortest route, 50 for one twice as long. */
  result: (state) => {
    const over = state.at === indexOf(...EXIT);
    return { over, won: over, score: over ? Math.round((100 * state.shortest) / state.steps) : 0 };
  },

  status: (state) => (state.at === indexOf(...EXIT)
    ? `Out in ${state.steps} steps. The shortest way is ${state.shortest}`
    : `${state.steps} steps`),

  /** What A* and breadth-first search do from here: shown on request. */
  hint: (state) => {
    const from = positionOf(state.at);
    const star = findPath(state.walls, from, EXIT);
    return {
      looked: star.looked, path: star.path,
      text: `${star.path.length - 1} steps to the exit. A* looked at ${star.looked.length} cells to find that, breadth-first search needs ${breadthFirst(state.walls, from, EXIT).looked.length}. Blue: looked at. Yellow: the path.`
    };
  },

  blocks: (state, hint) => [
    ...state.walls.flatMap((wall, cell) => (wall ? [{ at: [...positionOf(cell), 0], kind: 'wall', tall: 0.8 }] : [])),
    ...(hint ? hint.looked.filter((cell) => !hint.path.includes(cell)).map((cell) => ({ at: [...positionOf(cell), 0], kind: 'looked', tall: 0.05 })) : []),
    ...(hint ? hint.path : state.seen).filter((cell) => cell !== state.at && cell !== indexOf(...EXIT)).map((cell) => ({ at: [...positionOf(cell), 0], kind: hint ? 'path' : 'seen', tall: 0.06 })),
    ...(state.at === indexOf(...EXIT) ? [] : [{ at: [...EXIT, 0], kind: 'exit', tall: 0.15 }]),
    { at: [...positionOf(state.at), 0], kind: 'head', tall: 0.6 }
  ]
};
