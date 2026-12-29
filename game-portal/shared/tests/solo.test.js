import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { soloGames, replay, snake, cubeSnake } from '../games/solo/index.js';
import { twenty48, slide } from '../games/solo/twenty48.js';
import { minesweeper } from '../games/solo/minesweeper.js';
import { maze, buildMaze, findPath, breadthFirst } from '../games/solo/maze.js';
import { lightsOut, solve } from '../games/solo/lightsOut.js';
import { randomFrom, pick, shuffle } from '../random.js';

/** Plays random moves until the end, or 400 moves. Returns every state. */
const playRandomly = (game, seed) => {
  const random = randomFrom(seed);
  const states = [game.newGame(seed)];
  const moves = [];
  while (moves.length < 400) {
    const legal = game.legalMoves(states.at(-1));
    if (!legal.length) break;
    moves.push(legal[Math.floor(random() * legal.length)]);
    states.push(game.applyMove(states.at(-1), moves.at(-1)));
  }
  return { states, moves };
};

describe('random numbers', () => {
  test('the same seed gives the same numbers, and they are spread evenly', () => {
    const [a, b] = [randomFrom(5), randomFrom(5)];
    const buckets = Array(10).fill(0);
    for (let i = 0; i < 100_000; i++) {
      const value = a();
      assert.equal(value, b());
      buckets[Math.floor(value * 10)]++;
    }
    assert.ok(buckets.every((n) => n > 9_600 && n < 10_400), buckets.join());
  });

  test('pick stays in range and continues like randomFrom', () => {
    const random = randomFrom(8);
    let seed = 8;
    for (let i = 0; i < 1000; i++) {
      const [value, next] = pick(seed, 7);
      assert.equal(value, Math.floor(random() * 7));
      seed = next;
    }
  });

  test('shuffle keeps every item and makes every order about equally often', () => {
    const random = randomFrom(1);
    const seen = {};
    for (let i = 0; i < 6000; i++) { const key = shuffle([1, 2, 3], random).join(''); seen[key] = (seen[key] || 0) + 1; }
    assert.equal(Object.keys(seen).length, 6);
    assert.ok(Object.values(seen).every((n) => n > 850 && n < 1150));
  });
});

describe('every solo game', () => {
  for (const game of soloGames) {
    test(`${game.name}: random games keep the rules`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        const { states, moves } = playRandomly(game, seed);
        const last = states.at(-1);
        assert.equal(game.result(last).over, game.legalMoves(last).length === 0);
        assert.ok(Number.isInteger(game.result(last).score));
        assert.deepEqual(replay(game, seed, moves), last); // the server checks scores like this
        for (const state of [states[0], last]) {
          const places = game.blocks(state).map((block) => block.at);
          assert.equal(new Set(places.map(String)).size, places.length, 'two blocks in one place');
          assert.ok(places.every((at) => at.every((v, axis) => v >= 0 && v < game.size[axis])));
        }
      }
    });

    test(`${game.name}: old states are never changed, and impossible moves are refused`, () => {
      const { states } = playRandomly(game, 3);
      const copies = states.map((s) => JSON.stringify(s));
      playRandomly(game, 3);
      assert.deepEqual(states.map((s) => JSON.stringify(s)), copies);
      for (const bad of ['', 'X', 'o999', undefined, null, '__proto__']) assert.throws(() => game.applyMove(states[0], bad), String(bad));
    });
  }

  test('a replay with too many moves is refused', () => {
    assert.throws(() => replay(maze, 1, Array(20_001).fill('R')), /Too many/);
  });
});

describe('2048', () => {
  test('slides and merges a row', () => {
    assert.deepEqual(slide([2, 0, 2, 4]), [[4, 4, 0, 0], 4]);
    assert.deepEqual(slide([2, 2, 2, 2]), [[4, 4, 0, 0], 8]);
    assert.deepEqual(slide([4, 2, 2, 0]), [[4, 4, 0, 0], 4]); // the new 4 doesn't merge again
    assert.deepEqual(slide([2, 4, 8, 16]), [[2, 4, 8, 16], 0]);
  });

  test('directions', () => {
    const state = { board: [2, 0, 0, 2, ...Array(8).fill(0), 2, 0, 0, 0], seed: 1, points: 0 };
    const after = (move) => { const { board, added } = twenty48.applyMove(state, move); board[added] = 0; return board; };
    assert.deepEqual(after('L'), [4, 0, 0, 0, ...Array(8).fill(0), 2, 0, 0, 0]);
    assert.deepEqual(after('R'), [0, 0, 0, 4, ...Array(8).fill(0), 0, 0, 0, 2]);
    assert.deepEqual(after('U'), [4, 0, 0, 2, ...Array(12).fill(0)]);
    assert.deepEqual(after('D'), [...Array(12).fill(0), 4, 0, 0, 2]);
  });

  test('the tiles always add up: a move only adds the new one', () => {
    const { states } = playRandomly(twenty48, 4);
    const sum = (s) => s.board.reduce((a, b) => a + b);
    states.slice(1).forEach((state, i) => assert.equal(sum(state) - sum(states[i]), state.board[state.added]));
  });
});

describe('Snake', () => {
  test('eats and grows, and food never lies on the snake', () => {
    for (const game of [snake, cubeSnake]) {
      for (const state of playRandomly(game, 6).states) assert.ok(!state.snake.includes(state.food));
      const start = game.newGame(1);
      const state = game.applyMove({ ...start, food: start.snake[0] + 1 }, 'R');
      assert.deepEqual([state.snake.length, game.result(state).score], [4, 1]);
    }
  });

  test('dies at a wall', () => {
    let state = { ...snake.newGame(1), food: 0 };
    for (let i = 0; i < 8; i++) state = snake.applyMove(state, 'R');
    assert.deepEqual(snake.result(state), { over: true, won: false, score: 0 });
  });

  test('may follow its own tail, but not bite its body', () => {
    // A 2x2 circle of length 4: the head moves to where the tail just was
    const circle = { snake: [17, 16, 0, 1], facing: 'R', dead: false, food: 100, seed: 1 };
    assert.equal(snake.applyMove(circle, 'U').dead, false);
    assert.equal(snake.applyMove({ ...circle, snake: [17, 16, 0, 1, 2] }, 'U').dead, true);
  });
});

describe('Minesweeper', () => {
  test('the first click is always safe and opens an area', () => {
    for (let seed = 0; seed < 100; seed++) {
      const state = minesweeper.applyMove(minesweeper.newGame(seed), 'o44');
      assert.equal(state.exploded, null);
      assert.ok(state.open.length >= 9);
      assert.equal(new Set(state.mines).size, 15);
    }
  });

  test('opening everything without a mine wins, a mine loses', () => {
    let state = minesweeper.applyMove(minesweeper.newGame(5), 'o0');
    assert.equal(minesweeper.applyMove(state, `o${state.mines[0]}`).exploded, state.mines[0]);
    for (let cell = 0; cell < 100; cell++) {
      if (!state.mines.includes(cell) && !state.open.includes(cell)) state = minesweeper.applyMove(state, `o${cell}`);
    }
    assert.deepEqual(minesweeper.result(state), { over: true, won: true, score: 85 });
  });

  test('a flag protects a cell', () => {
    const state = minesweeper.applyMove(minesweeper.newGame(5), 'f7');
    assert.throws(() => minesweeper.applyMove(state, 'o7'));
    assert.deepEqual(minesweeper.applyMove(state, 'f7').flags, []);
    assert.ok(!minesweeper.applyMove(state, 'o50').open.includes(7));
  });
});

describe('Maze', () => {
  test('every open cell can be reached', () => {
    for (let seed = 0; seed < 30; seed++) {
      const walls = buildMaze(seed);
      for (let cell = 0; cell < walls.length; cell += 7) {
        if (!walls[cell]) assert.ok(findPath(walls, [1, 1], [cell % 21, Math.floor(cell / 21)]));
      }
    }
  });

  test('A* finds a path as short as breadth-first search, and looks at fewer cells', () => {
    let [star, broad] = [0, 0];
    for (let seed = 0; seed < 200; seed++) {
      const walls = buildMaze(seed);
      const [a, b] = [findPath(walls, [1, 1], [19, 19]), breadthFirst(walls, [1, 1], [19, 19])];
      assert.equal(a.path.length, b.path.length);
      assert.ok(a.path.every((cell, i) => !walls[cell] && (i === 0 || [1, 21].includes(Math.abs(cell - a.path[i - 1])))));
      star += a.looked.length;
      broad += b.looked.length;
    }
    assert.ok(star < broad, `${star} against ${broad}`);
    console.log(`A* looked at ${Math.round(star / 200)} cells per maze, breadth-first search at ${Math.round(broad / 200)}`);
  });

  test('no way out', () => {
    const walls = buildMaze(1).map((wall, cell) => (cell === 19 + 19 * 21 ? false : wall || [18 + 19 * 21, 19 + 18 * 21].includes(cell)));
    assert.equal(findPath(walls, [1, 1], [19, 19]), null);
  });

  test('walking the shortest path scores 100', () => {
    let state = maze.newGame(12);
    const { path } = maze.hint(state);
    path.slice(1).forEach((cell, i) => { state = maze.applyMove(state, { 1: 'R', [-1]: 'L', 21: 'D', [-21]: 'U' }[cell - path[i]]); });
    assert.deepEqual(maze.result(state), { over: true, won: true, score: 100 });
  });
});

describe('Lights Out', () => {
  const play = (state, cells) => cells.reduce((s, cell) => lightsOut.applyMove(s, `p${cell}`), state);

  test('the solution turns every lamp off, in any order, and scores 100', () => {
    for (let seed = 0; seed < 200; seed++) {
      const state = lightsOut.newGame(seed);
      const cells = shuffle(solve(state.lamps), randomFrom(seed));
      assert.ok(cells.length >= 6);
      assert.deepEqual(lightsOut.result(play(state, cells)), { over: true, won: true, score: 100 });
    }
  });

  test('no shorter solution exists: compared with trying every list of up to 4 lamps', () => {
    const cross = (cell) => play({ lamps: 1 << 30, presses: 0 }, [cell]).lamps ^ (1 << 30);
    const shortest = new Map([[0, 0]]); // lamps -> presses, found by breadth-first search
    let last = [0];
    for (let presses = 1; presses <= 4; presses++) {
      const next = [];
      for (const lamps of last) {
        for (let cell = 0; cell < 25; cell++) {
          const after = lamps ^ cross(cell);
          if (!shortest.has(after)) { shortest.set(after, presses); next.push(after); }
        }
      }
      last = next;
    }
    assert.equal(shortest.size, 1 + 25 + 300 + 2300 + 12650);
    for (const [lamps, presses] of shortest) assert.equal(solve(lamps).length, presses);
  });

  test('knows when the lamps can\'t be turned off: only one in four patterns can', () => {
    assert.equal(solve(1), null);
    const random = randomFrom(9);
    const possible = Array.from({ length: 2000 }, () => solve(Math.floor(random() * 2 ** 25))).filter(Boolean).length;
    assert.ok(possible > 430 && possible < 570, String(possible));
  });

  test('pressing twice changes nothing', () => {
    const state = lightsOut.newGame(3);
    assert.equal(play(state, [12, 12]).lamps, state.lamps);
  });
});
