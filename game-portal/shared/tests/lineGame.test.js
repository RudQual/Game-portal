import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { connectFour, ticTacToe3D, games } from '../games/index.js';

const play = (game, moves) => moves.reduce((state, move) => game.applyMove(state, move), game.newGame());

/**
 * A second, slower way to find winners, written differently on purpose: list every possible
 * line on the empty board, then check each one. If both ways always agree, both are likely right.
 */
const allLines = (game) => {
  const [w, h, d] = game.size;
  const lines = new Map();
  for (let i = 0; i < w * h * d; i++) {
    const [x, y, z] = game.positionOf(i);
    for (let code = 0; code < 27; code++) {
      const step = [(code % 3) - 1, (Math.floor(code / 3) % 3) - 1, Math.floor(code / 9) - 1];
      if (step.every((s) => s === 0)) continue;
      const cells = Array.from({ length: game.need }, (_, n) => [x + step[0] * n, y + step[1] * n, z + step[2] * n]);
      if (!cells.every(([a, b, c]) => a >= 0 && a < w && b >= 0 && b < h && c >= 0 && c < d)) continue;
      const line = cells.map((c) => game.indexOf(...c)).sort((a, b) => a - b);
      lines.set(line.join(), line);
    }
  }
  return [...lines.values()];
};

/** Small repeatable random number generator, so a failure can be replayed. */
const randomFrom = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

describe('Connect Four', () => {
  test('wins across, up, and on both diagonals', () => {
    const wins = {
      across: [0, 0, 1, 1, 2, 2, 3],
      up: [0, 1, 0, 1, 0, 1, 0],
      'diagonal /': [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3],
      'diagonal \\': [6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3]
    };
    for (const [name, moves] of Object.entries(wins)) {
      const state = play(connectFour, moves);
      assert.equal(state.winner, 0, name);
      assert.equal(state.line.length, 4, name);
      assert.equal(play(connectFour, moves.slice(0, -1)).winner, null, `${name}: no win one move earlier`);
    }
  });

  test('a full column cannot be played', () => {
    const state = play(connectFour, [3, 3, 3, 3, 3, 3]);
    assert.ok(!connectFour.legalMoves(state).includes(3));
    assert.throws(() => connectFour.applyMove(state, 3), /Illegal move/);
  });
});

describe('4x4x4 Tic-Tac-Toe', () => {
  test('wins on the long diagonal through all four layers', () => {
    const at = ticTacToe3D.indexOf;
    const state = play(ticTacToe3D, [at(0, 0, 0), 1, at(1, 1, 1), 2, at(2, 2, 2), 3, at(3, 3, 3)]);
    assert.equal(state.winner, 0);
    assert.deepEqual([...state.line].sort((a, b) => a - b), [0, 21, 42, 63]);
  });

  test('a taken cell cannot be played again', () => {
    assert.throws(() => play(ticTacToe3D, [5, 5]), /Illegal move/);
  });
});

describe('every game', () => {
  test('has the known number of possible lines', () => {
    assert.equal(allLines(connectFour).length, 69);
    assert.equal(allLines(ticTacToe3D).length, 76);
  });

  test('bad moves are refused', () => {
    for (const game of games) {
      for (const move of [-1, 999, 1.5, '1', null, undefined, NaN]) {
        assert.throws(() => game.applyMove(game.newGame(), move), /Illegal move/);
      }
    }
  });

  test('a move never changes the old state', () => {
    for (const game of games) {
      const before = game.newGame();
      const copy = structuredClone(before);
      game.applyMove(before, 0);
      assert.deepEqual(before, copy);
    }
  });

  test('2,000 random games each: the fast win check always agrees with the slow one', () => {
    for (const game of games) {
      const lines = allLines(game);
      const slowWinner = (board) => {
        const line = lines.find((l) => board[l[0]] !== null && l.every((i) => board[i] === board[l[0]]));
        return line ? board[line[0]] : null;
      };
      const random = randomFrom(2026);
      let wins = 0;
      for (let n = 0; n < 2000; n++) {
        let state = game.newGame();
        while (!game.result(state).over) {
          const moves = game.legalMoves(state);
          state = game.applyMove(state, moves[Math.floor(random() * moves.length)]);
          assert.equal(state.winner, slowWinner(state.board), `${game.id}, game ${n}, move ${state.moves}`);
        }
        assert.deepEqual(game.legalMoves(state), []);
        assert.throws(() => game.applyMove(state, 0), /over/);
        if (state.winner !== null) wins++;
      }
      assert.ok(wins > 100, 'random play should produce plenty of wins');
    }
  });
});
