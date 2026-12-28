// shared/games/solo/snake.js: Snake on a flat board, and the same game inside a cube.
//
// The snake is a queue: every step adds a new head at the front and takes the tail off the end.
// When it eats, the tail stays, so it gets one longer.
import { pick } from '../../random.js';

// [x, y, z]: x to the right, y to the front, z upwards
const STEPS = { L: [-1, 0, 0], R: [1, 0, 0], U: [0, -1, 0], D: [0, 1, 0], A: [0, 0, 1], B: [0, 0, -1] };
const OPPOSITE = { L: 'R', R: 'L', U: 'D', D: 'U', A: 'B', B: 'A' };

export const createSnake = ({ id, name, description, size, speed }) => {
  const [width, height, depth] = size;
  const cells = width * height * depth;
  const moves = { L: 'left', R: 'right', U: 'up', D: 'down', ...(depth > 1 && { A: 'one layer up', B: 'one layer down' }) };
  const indexOf = ([x, y, z]) => x + y * width + z * width * height;
  const positionOf = (index) => [index % width, Math.floor(index / width) % height, Math.floor(index / (width * height))];

  /** Food in a random free cell, or null when the snake fills everything. */
  const placeFood = (snake, seed) => {
    const taken = new Set(snake);
    const free = Array.from({ length: cells }, (_, cell) => cell).filter((cell) => !taken.has(cell));
    if (!free.length) return { food: null, seed };
    const [n, next] = pick(seed, free.length);
    return { food: free[n], seed: next };
  };

  /** Where the head goes, or null if that's a wall. */
  const ahead = (state, move) => {
    const to = positionOf(state.snake[0]).map((value, axis) => value + STEPS[move][axis]);
    return to.every((value, axis) => value >= 0 && value < size[axis]) ? indexOf(to) : null;
  };

  // Turning back into its own neck isn't a mistake but a slip, so it isn't possible at all
  const legalMoves = (state) => (state.dead || state.food === null ? [] : Object.keys(moves).filter((move) => move !== OPPOSITE[state.facing]));

  return {
    id, name, description, size, moves, speed,
    ranked: true,

    newGame: (seed) => {
      const start = [Math.floor(width / 2), Math.floor(height / 2), Math.floor(depth / 2)];
      const snake = [0, 1, 2].map((back) => indexOf([start[0] - back, start[1], start[2]]));
      return { snake, facing: 'R', dead: false, ...placeFood(snake, seed >>> 0) };
    },

    legalMoves,

    applyMove: (state, move) => {
      if (!legalMoves(state).includes(move)) throw new Error(`Illegal move: ${move}`);
      const head = ahead(state, move);
      const eats = head === state.food;
      const body = eats ? state.snake : state.snake.slice(0, -1); // the tail leaves first, so its place is free
      if (head === null || body.includes(head)) return { ...state, facing: move, dead: true };
      const snake = [head, ...body];
      return { ...state, snake, facing: move, ...(eats && placeFood(snake, state.seed)) };
    },

    result: (state) => ({ over: state.dead || state.food === null, won: state.food === null, score: state.snake.length - 3 }),

    status: (state) => `${state.snake.length - 3} eaten`,

    /** What happens when the player presses nothing. */
    idleMove: (state) => state.facing,

    blocks: (state) => [
      ...state.snake.map((cell, i) => ({ at: positionOf(cell), kind: i ? 'snake' : state.dead ? 'dead' : 'head', tall: i ? 0.5 : 0.65 })),
      ...(state.food === null ? [] : [{ at: positionOf(state.food), kind: 'food', tall: 0.5 }])
    ]
  };
};
