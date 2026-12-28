import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { connectFour, ticTacToe3D, games } from '../games/index.js';
import { createLineGame } from '../games/lineGame.js';
import { Position, linesOf } from '../bots/position.js';
import { minimax, isWin } from '../bots/minimax.js';
import { mcts } from '../bots/mcts.js';
import { bots } from '../bots/index.js';
import { randomFrom } from '../random.js';

const play = (game, moves) => moves.reduce((state, move) => game.applyMove(state, move), game.newGame());
const ticTacToe = createLineGame({ id: 'xo', name: 'xo', description: '', size: [3, 3, 1], need: 3, gravity: false, players: ['X', 'O'] });

describe('position', () => {
  test('knows the number of lines', () => {
    assert.equal(linesOf(ticTacToe).lines.length, 8);
    assert.equal(linesOf(connectFour).lines.length, 69);
    assert.equal(linesOf(ticTacToe3D).lines.length, 76);
  });

  test('agrees with the rules in random games, and undo restores everything', () => {
    const random = randomFrom(7);
    for (const game of games) {
      for (let n = 0; n < 150; n++) {
        let state = game.newGame();
        const position = new Position(game, state);
        const before = [];
        while (!game.result(state).over) {
          const moves = game.legalMoves(state);
          assert.deepEqual(position.moves().sort((a, b) => a - b), moves);
          before.push(JSON.stringify([position.board, position.score, position.turn]));
          const move = moves[Math.floor(random() * moves.length)];
          state = game.applyMove(state, move);
          position.play(move);
        }
        assert.equal(position.winner, state.winner);
        assert.equal(position.over, true);
        assert.equal(position.score, new Position(game, state).score);
        while (before.length) {
          position.undo();
          assert.equal(JSON.stringify([position.board, position.score, position.turn]), before.pop());
        }
      }
    }
  });
});

describe('minimax', () => {
  test('gives the same answer as looking at everything', () => {
    // A second minimax: no shortcuts, uses the rules directly. Slow, but hard to get wrong.
    const simple = (state) => {
      const { over, winner } = ticTacToe.result(state);
      if (over) return winner === null ? 0 : -1;
      return Math.max(...ticTacToe.legalMoves(state).map((m) => 0 - simple(ticTacToe.applyMove(state, m))));
    };
    const random = randomFrom(3);
    for (let n = 0; n < 60; n++) {
      let state = ticTacToe.newGame();
      for (let i = 0; i < 2 + (n % 4); i++) {
        const moves = ticTacToe.legalMoves(state);
        if (moves.length) state = ticTacToe.applyMove(state, moves[Math.floor(random() * moves.length)]);
      }
      if (ticTacToe.result(state).over) continue;
      const { move, score } = minimax(ticTacToe, state, { depth: 9, budget: 1e6 });
      assert.equal(isWin(score) ? Math.sign(score) : 0, simple(state)); // how good the position is
      assert.equal(0 - simple(ticTacToe.applyMove(state, move)), simple(state)); // and the move keeps it
    }
  });

  test('wins at once, even when it could also block', () => {
    assert.equal(minimax(connectFour, play(connectFour, [0, 6, 0, 6, 0, 6])).move, 0);
  });

  test('blocks three in a row', () => {
    assert.equal(minimax(connectFour, play(connectFour, [0, 6, 0, 5, 0])).move, 0);
  });

  test('sees an open three coming', () => {
    // Red has two in the middle of the bottom row. One more, and Yellow can't stop both ends.
    const state = play(connectFour, [2, 2, 3]);
    assert.ok([1, 4].includes(minimax(connectFour, state, { depth: 5 }).move));
  });

  test('stays inside its budget', () => {
    assert.ok(minimax(ticTacToe3D, ticTacToe3D.newGame(), { depth: 10, budget: 5000 }).looked <= 5000);
  });
});

describe('mcts', () => {
  test('wins at once and blocks', () => {
    assert.equal(mcts(connectFour, play(connectFour, [0, 6, 0, 6, 0, 6])).move, 0);
    assert.equal(mcts(connectFour, play(connectFour, [0, 6, 0, 5, 0])).move, 0);
  });

  test('counts every game once, and the same seed gives the same answer', () => {
    const answer = mcts(connectFour, connectFour.newGame(), { games: 500, seed: 9 });
    assert.equal(answer.scores.reduce((sum, s) => sum + s.visits, 0), 500);
    assert.deepEqual(mcts(connectFour, connectFour.newGame(), { games: 500, seed: 9 }), answer);
    assert.ok(answer.scores.every((s) => s.score >= 0 && s.score <= 1));
  });
});

test('every bot plays legal moves to the end in every game', () => {
  for (const game of games) {
    for (const bot of bots) {
      let state = game.newGame();
      const random = randomFrom(11);
      for (let n = 0; !game.result(state).over; n++) {
        const moves = game.legalMoves(state);
        const move = n % 2 && n < 12 ? bot.think(game, state, n).move : moves[Math.floor(random() * moves.length)];
        assert.ok(moves.includes(move));
        state = game.applyMove(state, move);
      }
    }
  }
});
