// Looks at one move after the other and reports each one, so the page can show how far it is.
import { findGame } from '@shared/games/index.js';
import { review } from '@shared/bots/review.js';

self.onmessage = ({ data: { game, states } }) => {
  for (const item of review(findGame(game), states)) self.postMessage(item);
};
