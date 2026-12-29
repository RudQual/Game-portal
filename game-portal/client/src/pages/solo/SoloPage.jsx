import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../utils/api';
import ErrorBoundary from '../games/ErrorBoundary';
import Leaderboard from './Leaderboard';
import SoloBoard2D from './SoloBoard2D';
import '../games/games.css';
import './solo.css';

const SoloBoard3D = lazy(() => import('./SoloBoard3D'));

const KEYS = {
  ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D',
  a: 'L', d: 'R', w: 'U', s: 'D', e: 'A', q: 'B'
};
const ARROWS = { L: '←', R: '→', U: '↑', D: '↓', A: 'Layer up (E)', B: 'Layer down (Q)' };
const SWIPE = 24; // pixels

const randomSeed = () => Math.floor(Math.random() * 2 ** 32);

/**
 * Page for every game in shared/games/solo.
 * `daily`: the game of the day, { id, seed }. There's one try, so no "New game". `children` go below the board.
 */
const SoloPage = ({ game, daily, onSaved, children }) => {
  const [seed, setSeed] = useState(randomSeed);
  const [state, setState] = useState(() => game.newGame(seed));
  const [view, setView] = useState('2d');
  const [hint, setHint] = useState(null);
  const [flagging, setFlagging] = useState(false); // for touch screens, where there is no right click
  const [running, setRunning] = useState(false);   // only for games that move by themselves
  const [saved, setSaved] = useState(null);        // what the server said about the finished game
  const [version, setVersion] = useState(0);

  // Not shown, so changes don't have to draw the page again
  const latest = useRef(state);
  const moves = useRef('');
  const run = useRef(null);      // the game on the server, if this one counts
  const wanted = useRef([]);     // keys pressed since the last step of the snake

  const { over, won, score } = game.result(state);

  const begin = useCallback((newSeed, newRun = null) => {
    const first = game.newGame(newSeed);
    latest.current = first;
    moves.current = '';
    run.current = newRun;
    wanted.current = [];
    setSeed(newSeed);
    setState(first);
    setHint(null);
    setRunning(false);
    setSaved(null);
  }, [game]);

  /** A game that counts gets its seed from the server. Without a login or a server you just play. */
  const newGame = useCallback(async () => {
    if (daily) return begin(daily.seed, daily.id);
    if (!game.ranked || !localStorage.getItem('token')) return begin(randomSeed());
    try {
      const { data } = await api.post('/runs', { game: game.id });
      return begin(data.seed, data.id);
    } catch {
      return begin(randomSeed());
    }
  }, [game, daily, begin]);

  useEffect(() => { newGame(); }, [newGame]);

  const play = useCallback((move) => {
    if (!game.legalMoves(latest.current).includes(move)) return;
    const next = game.applyMove(latest.current, move);
    latest.current = next;
    moves.current += move;
    setState(next);
    setHint(null);
    if (game.result(next).over && run.current) {
      api.post(`/runs/${run.current}/finish`, { moves: moves.current })
        .then((res) => setSaved(res.data))
        .catch((err) => setSaved({ error: err.response?.data?.message || 'The server didn\'t answer' }))
        .finally(() => { setVersion((v) => v + 1); onSaved?.(); });
      run.current = null;
    }
  }, [game, onSaved]);

  /** A direction was pressed. Games with a clock remember it until the next step. */
  const press = useCallback((move) => {
    if (!game.moves?.[move]) return;
    if (!game.speed) { play(move); return; }
    if (game.result(latest.current).over) return;
    if (wanted.current.length < 2) wanted.current.push(move); // two quick turns are both kept
    setRunning(true);
  }, [game, play]);

  // The clock
  useEffect(() => {
    if (!running || over) return undefined;
    const clock = setInterval(() => {
      const now = latest.current;
      let move = wanted.current.shift();
      if (!move || !game.legalMoves(now).includes(move)) move = game.idleMove(now);
      play(move);
    }, game.speed);
    return () => clearInterval(clock);
  }, [running, over, game, play]);

  useEffect(() => {
    if (!game.moves) return undefined;
    const onKey = (e) => {
      const move = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!move || e.ctrlKey || e.metaKey || e.altKey || !game.moves[move]) return;
      e.preventDefault(); // arrow keys scroll the page otherwise
      press(move);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, press]);

  const touch = useRef(null);
  const swipe = view === '2d' && game.moves ? {
    onPointerDown: (e) => { touch.current = [e.clientX, e.clientY]; },
    onPointerUp: (e) => {
      if (!touch.current) return;
      const [dx, dy] = [e.clientX - touch.current[0], e.clientY - touch.current[1]];
      touch.current = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
      press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
    }
  } : {};

  const pick = game.moveAt && !over ? (at, other) => play(game.moveAt(at, other !== flagging)) : undefined;
  const board = { game, blocks: game.blocks(state, hint), onPick: game.moveAt ? pick || (() => {}) : undefined };

  return (
    <div className="game-page">
      <header className="game-top">
        <Link to="/">← All games</Link>
        <h1>{daily ? `Game of the day: ${game.name}` : game.name}</h1>
        <p>{game.description}</p>
      </header>

      <div className="game-bar">
        <p className="game-status" role="status">
          {over ? `${won ? 'You did it!' : 'Game over.'} ${game.status(state)}` : game.status(state)}
        </p>
        <div className="view-switch" role="group" aria-label="View">
          {['2d', '3d'].map((option) => (
            <button key={option} aria-pressed={view === option} onClick={() => setView(option)}>{option.toUpperCase()}</button>
          ))}
        </div>
        {game.hint && <button onClick={() => setHint(hint ? null : game.hint(state))} disabled={over}>{hint ? 'Hide' : 'Show'} {game.hintName}</button>}
        {game.flags && <button aria-pressed={flagging} onClick={() => setFlagging(!flagging)}>⚑ Flag{flagging ? 'ging' : ''}</button>}
        {game.speed && running && !over && <button onClick={() => setRunning(false)}>Pause</button>}
        {!daily && <button onClick={newGame}>New game</button>}
      </div>

      {hint && <p className="solo-note">{hint.text}</p>}
      {saved && (
        <p className="solo-note" role="status">
          {saved.error ? `This score wasn't saved: ${saved.error}.`
            : saved.rank === null ? 'Saved: 0 points. You need at least one to get on the list.'
              : `Saved: ${saved.score.toLocaleString()} points. ${daily ? `Place ${saved.rank} today.` : `Your best is ${saved.best.toLocaleString()}, place ${saved.rank}.`}`}
        </p>
      )}
      {game.speed && !running && !over && <p className="solo-note">Press an arrow key{game.moves.A ? ', E (up) or Q (down)' : ''} to move.</p>}

      <div className="solo-play" {...swipe}>
        {view === '2d' ? <SoloBoard2D {...board} /> : (
          <ErrorBoundary message="3D isn't available in this browser. The 2D view has the same game.">
            <Suspense fallback={<p className="board-3d board-loading">Loading the 3D view...</p>}>
              <SoloBoard3D key={seed} {...board} />
            </Suspense>
          </ErrorBoundary>
        )}
      </div>

      {game.moves && (
        <div className="solo-pad" role="group" aria-label="Directions">
          {Object.keys(game.moves).map((move) => (
            <button key={move} className={`pad-${move}`} aria-label={game.moves[move]} onClick={() => press(move)}>{ARROWS[move]}</button>
          ))}
        </div>
      )}
      {view === '3d' && <p className="game-help">Drag to turn the board. Scroll or pinch to zoom.</p>}
      {game.ranked && !localStorage.getItem('token') && <p className="game-help"><Link to="/login">Log in</Link> before you play to get on the leaderboard.</p>}
      {children}
      {game.ranked && !daily && <Leaderboard game={game} version={version} />}
    </div>
  );
};

export default SoloPage;
