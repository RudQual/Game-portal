// shared/bots/minimax.js: a bot that looks ahead.
//
// "If I go here, the best answer is there, then my best answer is ..." Both sides always pick
// their best move: one wants the highest score, the other the lowest. That's minimax.
//
// Alpha-beta makes it faster without changing the answer: once a move is known to be worse than
// one we already have, it doesn't matter HOW much worse, so we stop looking at it.
import { Position } from './position.js';

const WIN = 1e6;
/** Is the end of the game known: a certain win, or a certain loss? */
export const isWin = (score) => Math.abs(score) >= WIN;

class OutOfBudget extends Error {}

/**
 * @param depth  how many moves to look ahead, at most
 * @param budget how many positions to look at, at most. Not a time limit, so the same position
 *               always gives the same move, on a fast and on a slow computer.
 * @returns { move, score, scores: [{ move, score }], looked, depth }. Scores are from the bot's own view.
 *          Only the best one is exact. The others are "at most this", because of alpha-beta.
 */
export const minimax = (game, state, { depth = 8, budget = 200_000 } = {}) => {
  const position = new Position(game, state);
  let looked = 0;

  /** The score for the player to move, looking `left` moves ahead. */
  const search = (left, alpha, beta) => {
    if (++looked > budget) throw new OutOfBudget();
    // The other player just won. With more moves left it happened earlier, which is worse for us.
    if (position.winner !== null) return -(WIN + left);
    if (position.full) return 0;
    if (left === 0) return position.turn === 0 ? position.score : -position.score;

    let best = -Infinity;
    for (const move of position.moves()) {
      position.play(move);
      let score;
      try { score = -search(left - 1, -beta, -alpha); } finally { position.undo(); }
      if (score > best) best = score;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break; // the other player won't let it come to this
    }
    return best;
  };

  let answer = { move: position.moves()[0], scores: [], depth: 0 };
  // First 1 move ahead, then 2, then 3... When the budget ends, the last complete answer counts.
  for (let ahead = 1; ahead <= depth; ahead++) {
    try {
      // Start with the moves that looked best a moment ago: the sooner a good one is known, the more is skipped
      const before = new Map(answer.scores.map((s) => [s.move, s.score]));
      const moves = position.moves().sort((a, b) => (before.get(b) ?? 0) - (before.get(a) ?? 0));
      const scores = [];
      let best = { score: -Infinity };
      for (const move of moves) {
        position.play(move);
        try { scores.push({ move, score: -search(ahead - 1, -Infinity, -best.score) }); } finally { position.undo(); }
        if (scores.at(-1).score > best.score) best = scores.at(-1);
      }
      answer = { move: best.move, score: best.score, scores, depth: ahead };
      if (isWin(best.score)) break; // the end is known, deeper changes nothing
    } catch (error) {
      if (!(error instanceof OutOfBudget)) throw error;
      break;
    }
  }
  return { ...answer, looked: Math.min(looked, budget) };
};
