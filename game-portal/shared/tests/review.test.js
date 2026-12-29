import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { connectFour, games } from '../games/index.js';
import { review } from '../bots/review.js';
import { isWin, minimax } from '../bots/minimax.js';
import { randomFrom } from '../random.js';

const play = (game, moves) => moves.reduce((states, move) => [...states, game.applyMove(states.at(-1), move)], [game.newGame()]);
const mistakes = (game, moves, options) => [...review(game, play(game, moves), options)].filter((item) => item.mistake);

describe('Game review', () => {
  test('a win that was there and not taken', () => {
    // Red has three on top of each other in column 0, and plays somewhere else
    const [first] = mistakes(connectFour, [0, 1, 0, 1, 0, 2, 6]);
    assert.deepEqual(first, { index: 6, player: 1, move: 2, mistake: 'lost', better: 0, turns: 1, couldWin: false });
    const last = mistakes(connectFour, [0, 1, 0, 1, 0, 2, 6]).at(-1);
    assert.deepEqual([last.index, last.player, last.mistake, last.better, last.turns], [7, 0, 'missed', 0, 1]);
  });

  test('a winning move is never a mistake', () => {
    const items = [...review(connectFour, play(connectFour, [0, 1, 0, 1, 0, 1, 0]))];
    assert.equal(items.length, 7);
    assert.equal(items.at(-1).mistake, undefined);
  });

  test('two open ends: the last chance was one move earlier', () => {
    // Red gets three in a row on the floor with both ends free: 2 and 3, then 4
    const found = mistakes(connectFour, [3, 3, 2, 3, 4]);
    assert.deepEqual(found.map((m) => [m.index, m.mistake, m.turns]), [[4, 'lost', 2]]);
    assert.ok([1, 4].includes(found[0].better)); // it has to stand next to the two
  });

  test('what it says can be checked: the better move is never lost as fast', () => {
    for (const game of games) {
      const random = randomFrom(5);
      const states = [game.newGame()];
      while (!game.result(states.at(-1)).over) {
        const legal = game.legalMoves(states.at(-1));
        states.push(game.applyMove(states.at(-1), legal[Math.floor(random() * legal.length)]));
      }
      const items = [...review(game, states, { depth: 5, budget: 20_000 })];
      assert.equal(items.length, states.length - 1);
      const found = items.filter((item) => item.mistake);
      assert.ok(found.length, 'random players make mistakes');
      for (const { index, mistake, better, turns } of found) {
        const next = game.applyMove(states[index - 1], better);
        const depth = 2 * turns - 1;
        const reply = next.winner === null ? minimax(game, next, { depth, budget: 5_000_000 }) : { score: -Infinity };
        if (mistake === 'missed') assert.ok(reply.score === -Infinity || (isWin(reply.score) && reply.score < 0), `${game.id} ${index}`);
        else assert.ok(!(isWin(reply.score) && reply.score > 0), `${game.id} ${index}`);
      }
    }
  });
});
