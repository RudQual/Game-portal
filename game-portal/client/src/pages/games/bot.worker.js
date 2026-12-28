// The bots think in a worker: a hundred milliseconds of thinking would freeze the 3D view.
import { findGame } from '@shared/games/index.js';
import { findBot } from '@shared/bots/index.js';

self.onmessage = ({ data: { id, game, bot, state, seed } }) => {
  self.postMessage({ id, answer: findBot(bot).think(findGame(game), state, seed) });
};
