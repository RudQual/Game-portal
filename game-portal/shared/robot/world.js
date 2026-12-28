// shared/robot/world.js: the board the robot lives on, and what its actions do there.
import { parse, run, lengthOf, RobotError } from './language.js';

// Directions in the order of turning right
const DIRECTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const ARROWS = { '^': 0, '>': 1, v: 2, '<': 3 };
export const MOST_STEPS = 5000;

/** Reads a level's map: # wall, . floor, * star, E exit, and ^ > v < for the robot. */
export const readMap = (rows) => {
  const world = { size: [rows[0].length, rows.length, 1], walls: [], stars: [], exit: null, at: null, facing: 0 };
  rows.forEach((row, y) => [...row].forEach((sign, x) => {
    if (sign === '#') world.walls.push([x, y]);
    if (sign === '*') world.stars.push([x, y]);
    if (sign === 'E') world.exit = [x, y];
    if (sign in ARROWS) Object.assign(world, { at: [x, y], facing: ARROWS[sign] });
  }));
  return world;
};

const same = ([ax, ay], [bx, by]) => ax === bx && ay === by;
const isWall = ({ size: [width, height], walls }, [x, y]) => x < 0 || y < 0 || x >= width || y >= height || walls.some((wall) => same(wall, [x, y]));
const ahead = ({ at, facing }) => [at[0] + DIRECTIONS[facing][0], at[1] + DIRECTIONS[facing][1]];

export const sense = (world, sensor) => ({
  wall: () => isWall(world, ahead(world)),
  star: () => world.stars.some((star) => same(star, world.at)),
  exit: () => same(world.exit, world.at)
})[sensor]();

/** A new world after one action. Throws when the robot can't do it. */
export const act = (world, action, line) => {
  if (action === 'turn left') return { ...world, facing: (world.facing + 3) % 4 };
  if (action === 'turn right') return { ...world, facing: (world.facing + 1) % 4 };
  if (action === 'take') {
    if (!sense(world, 'star')) throw new RobotError('There is no star here to take', line);
    return { ...world, stars: world.stars.filter((star) => !same(star, world.at)) };
  }
  if (sense(world, 'wall')) throw new RobotError('The robot walked into a wall', line);
  return { ...world, at: ahead(world) };
};

export const isSolved = (world) => world.stars.length === 0 && same(world.exit, world.at);

/** Runs a program in a level, one step per `next()`. Yields { line, action, world }. */
export function* play(program, start) {
  let world = start;
  let steps = 0;
  for (const step of run(program, (sensor) => sense(world, sensor))) {
    if (++steps > MOST_STEPS) throw new RobotError(`Still not done after ${MOST_STEPS} steps. Does a loop never end?`, step.line);
    if (step.action) world = act(world, step.action, step.line);
    yield { ...step, world };
  }
}

/** Runs a program in every map of a level. One program has to solve all of them. */
export const judge = (text, level) => {
  const program = parse(text);
  for (const [i, map] of level.maps.entries()) {
    let world = readMap(map);
    for (const step of play(program, world)) world = step.world;
    if (!isSolved(world)) return { solved: false, map: i, length: lengthOf(program) };
  }
  return { solved: true, length: lengthOf(program) };
};

/** What to draw, for the same 2D and 3D views as the other games. */
export const blocksOf = (world) => {
  const robot = { at: [...world.at, 0], kind: 'robot', text: '▲▶▼◀'[world.facing], tall: 0.6 };
  const free = (at) => !same(at, world.at);
  return [
    ...world.walls.map((at) => ({ at: [...at, 0], kind: 'wall', tall: 0.8 })),
    ...world.stars.filter(free).map((at) => ({ at: [...at, 0], kind: 'star', text: '★', tall: 0.25 })),
    ...(free(world.exit) ? [{ at: [...world.exit, 0], kind: 'exit', tall: 0.12 }] : []),
    robot
  ];
};
