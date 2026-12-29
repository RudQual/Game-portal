// shared/bots/review.js: looks at a finished game and finds the moves that decided it.
//
// It only reports what it can prove by looking ahead, never "I would have played something else":
//   missed   a sure win was there, and the move played doesn't lead to one
//   lost     the move gives the other player a sure win, and another move would not have
import { isWin, minimax } from './minimax.js';

const DEPTH = 8;
const BUDGET = 60_000;

/** The move that led to a state. */
const moveInto = (game, state) => game.moveAt(...game.positionOf(state.lastCell));

/**
 * @param states every state of the game, from the first to the last
 * @returns a generator, one item per move, so that a page can show how far it is:
 *          { index, player, move } and for a mistake also { mistake, better, turns }
 *          `turns`: how many turns the winner needs, counting the winning one
 */
export function* review(game, states, { depth = DEPTH, budget = BUDGET } = {}) {
  for (let index = 1; index < states.length; index++) {
    const [before, after] = [states[index - 1], states[index]];
    const item = { index, player: before.turn, move: moveInto(game, after) };
    if (after.winner !== null) { yield item; continue; } // it won: nothing to improve

    const best = minimax(game, before, { depth, budget });
    const canWin = isWin(best.score) && best.score > 0;
    if (canWin && best.move === item.move) { yield item; continue; }

    // The same search from the other side of the table
    const reply = game.result(after).over ? { score: 0, depth: 0 } : minimax(game, after, { depth, budget });
    const stillWins = isWin(reply.score) && reply.score < 0;
    const loses = isWin(reply.score) && reply.score > 0;

    if (loses && !(isWin(best.score) && best.score < 0) && best.depth > reply.depth) {
      // best.depth > reply.depth: the better move was checked at least as far as the loss lies ahead
      yield { ...item, mistake: 'lost', better: best.move, turns: Math.ceil(reply.depth / 2), couldWin: canWin };
    } else if (canWin && !stillWins) {
      yield { ...item, mistake: 'missed', better: best.move, turns: Math.ceil(best.depth / 2) };
    } else {
      yield item;
    }
  }
}
