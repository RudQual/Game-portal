import { useEffect, useRef, useState } from 'react';

const MIN_THINKING = 450; // ms. An answer in no time feels like a glitch, not like an opponent

/** Asks the bot for a move when it's its turn. Returns what it said about its last move. */
export default function useBot({ game, bot, state, isTurn, onMove }) {
  const [said, setSaid] = useState(null);
  const worker = useRef(null);
  const onMoveRef = useRef(onMove);
  useEffect(() => { onMoveRef.current = onMove; });

  useEffect(() => () => { worker.current?.terminate(); worker.current = null; }, []);

  useEffect(() => {
    if (!bot || !isTurn) return undefined;
    worker.current ||= new Worker(new URL('./bot.worker.js', import.meta.url), { type: 'module' });
    const id = Math.random();
    const started = performance.now();
    let timer;
    const onAnswer = ({ data }) => {
      if (data.id !== id) return; // for a position that was undone meanwhile
      timer = setTimeout(() => {
        setSaid({ bot, ...data.answer });
        onMoveRef.current(data.answer.move);
      }, Math.max(0, MIN_THINKING - (performance.now() - started)));
    };
    const current = worker.current;
    current.addEventListener('message', onAnswer);
    current.postMessage({ id, game: game.id, bot: bot.id, state, seed: Math.floor(Math.random() * 2 ** 32) });
    return () => { current.removeEventListener('message', onAnswer); clearTimeout(timer); };
  }, [game, bot, state, isTurn]);

  return said;
}
