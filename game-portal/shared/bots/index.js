// shared/bots/index.js: the opponents a player can choose.
import { minimax } from './minimax.js';
import { mcts } from './mcts.js';
import { randomFrom } from '../random.js';

export const bots = [
  {
    id: 'easy', name: 'Easy', description: 'Looks 2 moves ahead, and sometimes plays anything',
    think: (game, state, seed) => {
      const random = randomFrom(seed);
      const answer = minimax(game, state, { depth: 2, budget: 20_000 });
      if (random() > 0.25) return answer;
      const moves = game.legalMoves(state);
      return { ...answer, move: moves[Math.floor(random() * moves.length)], careless: true };
    }
  },
  {
    id: 'medium', name: 'Medium', description: 'Looks 4 moves ahead',
    think: (game, state) => minimax(game, state, { depth: 4, budget: 30_000 })
  },
  {
    id: 'hard', name: 'Hard', description: 'Looks as far ahead as it can (minimax)',
    think: (game, state) => minimax(game, state, { depth: 10, budget: 400_000 })
  },
  {
    id: 'dreamer', name: 'Dreamer', description: 'Plays 3,000 random games in its head before every move (MCTS)',
    think: (game, state, seed) => mcts(game, state, { games: 3000, seed })
  }
];

export const findBot = (id) => bots.find((bot) => bot.id === id);
