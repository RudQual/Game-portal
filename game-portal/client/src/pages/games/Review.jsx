import React, { useEffect, useState } from 'react';

/** "column 4", or the full place on a board with layers. */
const nameOf = (game, move) => {
  if (game.gravity) return `column ${(move % game.size[0]) + 1}`;
  const [x, y, z] = game.positionOf(move);
  return `layer ${z + 1}, column ${x + 1}, row ${game.size[1] - y}`;
};

const inTurns = (n) => (n === 1 ? 'on the next turn' : `in ${n} turns`);

const explain = (game, { player, mistake, better, turns, couldWin }) => {
  const other = game.players[1 - player];
  if (mistake === 'missed') return `could have won ${turns === 1 ? 'right here' : `in ${turns} turns`}, starting with ${nameOf(game, better)}.`;
  return `${couldWin ? 'had a sure win, but now' : 'let'} ${other} ${couldWin ? 'can win' : 'win'} ${inTurns(turns)}. Better: ${nameOf(game, better)}.`;
};

/** Looks for the moves that decided a finished game. `shown` is the number of the move on the board. */
const Review = ({ game, states, shown, onShow }) => {
  const [items, setItems] = useState([]);
  const total = states.length - 1;

  useEffect(() => {
    setItems([]);
    const worker = new Worker(new URL('./review.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => setItems((before) => [...before, data]);
    worker.postMessage({ game: game.id, states });
    return () => worker.terminate();
  }, [game, states]);

  const mistakes = items.filter((item) => item.mistake);
  const done = items.length === total;

  return (
    <section className="review">
      <h2>Review</h2>
      <p role="status">
        {!done ? `Looking at move ${items.length + 1} of ${total}…`
          : mistakes.length ? `${mistakes.length} ${mistakes.length === 1 ? 'move' : 'moves'} decided this game. Pick one to see the better move.`
            : 'No clear mistake. Nobody missed a win that could be seen 8 moves ahead.'}
      </p>
      {mistakes.length > 0 && (
        <ol>
          {mistakes.map((item) => (
            <li key={item.index}>
              <button aria-pressed={shown?.index === item.index} onClick={() => onShow(shown?.index === item.index ? null : item)}>
                <span className={`piece-dot player-${item.player}`} aria-hidden="true" />
                <span><b>Move {item.index}:</b> {game.players[item.player]} {explain(game, item)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};

export default Review;
