// shared/bots/mcts.js: a bot that learns by playing. (Monte Carlo tree search)
//
// It knows nothing about good positions. It plays the game to the end thousands of times with
// random moves, and remembers how often each first move won. Moves that do well are tried more
// often, so most of the time goes into the moves that matter.
//
// AlphaGo used this same search, with a neural network in place of the random games.
import { Position } from './position.js';
import { randomFrom } from '../random.js';

const CURIOSITY = 1.4; // higher: tries unknown moves more. 1.4 (the square root of 2) is the textbook value

const newNode = (move, parent, position) => ({
  move, parent, children: [], untried: position.moves().reverse(), // taken from the end: best guesses first
  visits: 0,
  wins: 0 // for the player who made `move`
});

/** "UCB1": how well a move did so far, plus a bonus for moves that were hardly tried. */
const promise = (node) => node.wins / node.visits + CURIOSITY * Math.sqrt(Math.log(node.parent.visits) / node.visits);

/** @returns { move, score, scores: [{ move, score, visits }], looked }. A score is the share of games won, 0 to 1. */
export const mcts = (game, state, { games = 3000, seed = 1 } = {}) => {
  const position = new Position(game, state);
  const random = randomFrom(seed);
  const root = newNode(null, null, position);

  for (let i = 0; i < games; i++) {
    let node = root;
    let steps = 0;
    const play = (move) => { position.play(move); steps++; };

    // 1. Walk down the tree along the most promising moves
    while (!node.untried.length && node.children.length) {
      node = node.children.reduce((a, b) => (promise(b) > promise(a) ? b : a));
      play(node.move);
    }
    // 2. Add one new move to the tree
    if (node.untried.length) {
      play(node.untried.pop());
      const child = newNode(position.game.moveAt(...game.positionOf(position.played.at(-1))), node, position);
      node.children.push(child);
      node = child;
    }
    // 3. Play to the end with random moves
    const mover = 1 - position.turn; // who made node.move
    while (!position.over) {
      const moves = position.moves();
      play(moves[Math.floor(random() * moves.length)]);
    }
    // 4. Tell every move on the way how it ended. What is a win for one player is a loss for the other.
    let points = position.winner === null ? 0.5 : position.winner === mover ? 1 : 0;
    for (; node; node = node.parent) {
      node.visits++;
      node.wins += points;
      points = 1 - points;
    }
    while (steps--) position.undo();
  }

  // The move tried most often is safer than the one with the best average, which can be luck
  const best = root.children.reduce((a, b) => (b.visits > a.visits ? b : a));
  return {
    move: best.move,
    score: best.wins / best.visits,
    scores: root.children.map(({ move, visits, wins }) => ({ move, visits, score: wins / visits })),
    looked: games
  };
};
