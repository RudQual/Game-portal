import React, { Suspense, lazy, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { findGame } from '@shared/games/index.js';
import { findSoloGame } from '@shared/games/solo/index.js';
import { bots, findBot } from '@shared/bots/index.js';
import { isWin } from '@shared/bots/minimax.js';
import Board2D from './Board2D';
import ErrorBoundary from './ErrorBoundary';
import Review from './Review';
import SoloPage from '../solo/SoloPage';
import useBot from './useBot';
import api from '../../utils/api';
import './games.css';

// The 3D library is large, so it's downloaded only when someone opens a 3D view
const Board3D = lazy(() => import('./Board3D'));

const GamePage = () => {
  const { id } = useParams();
  const solo = findSoloGame(id);
  if (solo) return <SoloPage key={id} game={solo} />;

  const game = findGame(id);
  if (!game) {
    return (
      <div className="game-page">
        <p>There's no game at this address.</p>
        <Link to="/">All games</Link>
      </div>
    );
  }
  return <Game key={game.id} game={game} />; // the key gives each game its own fresh state
};

/** Starts a match on the server and opens its page. */
const Online = ({ game }) => {
  const [problem, setProblem] = useState('');
  const navigate = useNavigate();
  const here = useLocation().pathname;
  const start = async (path) => {
    if (!localStorage.getItem('token')) return navigate('/login', { state: { from: here } });
    try {
      const { data } = await api.post(`/matches${path}`, { game: game.id });
      return navigate(`/live/${data.code}`);
    } catch (err) {
      if (err.response?.status === 401) return navigate('/login', { state: { from: here } });
      return setProblem(err.response?.data?.message || 'The server didn\'t answer.');
    }
  };
  return (
    <div className="game-opponent">
      <span>Play online</span>
      <button onClick={() => start('')}>Invite a friend</button>
      <button onClick={() => start('/quick')}>Find an opponent</button>
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
};

/** One sentence about the bot's last move. */
const thoughts = ({ bot, looked, depth, score, careless }) => {
  const count = looked.toLocaleString();
  if (careless) return `${bot.name} didn't think and just played something.`;
  if (depth === undefined) return `${bot.name} played ${count} random games in its head and won ${Math.round(score * 100)}% of those with this move.`;
  const end = isWin(score) ? (score > 0 ? ' It is sure to win now.' : ' It sees that it can lose now.') : '';
  return `${bot.name} looked at ${count} positions, up to ${depth} ${depth === 1 ? 'move' : 'moves'} ahead.${end}`;
};

const Game = ({ game }) => {
  // Every state since the start. The last one is what's on the board; undo just removes it.
  const [history, setHistory] = useState([game.newGame()]);
  const [view, setView] = useState('2d');
  const [opponent, setOpponent] = useState('');  // a bot's id, or '' for a person
  const [botSeat, setBotSeat] = useState(1);     // the player the bot is: 0 begins
  const [reviewing, setReviewing] = useState(false);
  const [shown, setShown] = useState(null);      // the mistake to look at, instead of the end of the game

  const state = history[history.length - 1];
  const { over, winner } = game.result(state);

  const bot = findBot(opponent);
  const botTurn = !!bot && !over && state.turn === botSeat;
  const playMove = (move) => setHistory([...history, game.applyMove(state, move)]);
  const said = useBot({ game, bot, state, isTurn: botTurn, onMove: playMove });

  const play = (x, y, z) => {
    if (shown) return;
    const move = game.moveAt(x, y, z);
    if (botTurn || !game.legalMoves(state).includes(move)) return;
    playMove(move);
  };

  // Against a bot, undo goes back to your own last turn. Otherwise the bot would just move again.
  let back = history.length - 1;
  while (bot && back > 0 && history[back - 1].turn === botSeat) back--;
  const canUndo = back > 0 && !botTurn;

  const stopReview = () => { setReviewing(false); setShown(null); };
  const restart = (seat) => {
    stopReview();
    setBotSeat(seat);
    setHistory([game.newGame()]);
  };

  // While looking at a mistake: the board as it was, with the better move marked
  const onBoard = shown ? history[shown.index - 1] : state;
  const better = shown ? game.landingCell(onBoard, shown.better) : null;

  const status = shown ? `Before move ${shown.index}`
    : winner !== null ? `${game.players[winner]} wins!`
    : over ? "It's a draw."
      : botTurn ? `${bot.name} is thinking…`
        : `${game.players[state.turn]}'s turn`;
  const shownPlayer = shown ? shown.player : winner ?? (over ? null : state.turn);

  return (
    <div className="game-page">
      <header className="game-top">
        <Link to="/">← All games</Link>
        <h1>{game.name}</h1>
        <p>{game.description}</p>
      </header>

      <div className="game-bar">
        <p className="game-status" role="status">
          {shownPlayer !== null && <span className={`piece-dot player-${shownPlayer}`} aria-hidden="true" />}
          {status}
        </p>
        <div className="view-switch" role="group" aria-label="View">
          {['2d', '3d'].map((option) => (
            <button key={option} aria-pressed={view === option} onClick={() => setView(option)}>
              {option.toUpperCase()}
            </button>
          ))}
        </div>
        {over && !reviewing && <button onClick={() => setReviewing(true)}>Review</button>}
        {shown && <button onClick={() => setShown(null)}>Back to the end</button>}
        <button onClick={() => { stopReview(); setHistory(history.slice(0, back)); }} disabled={!canUndo}>Undo</button>
        <button onClick={() => restart(botSeat)} disabled={history.length === 1}>New game</button>
      </div>

      <div className="game-opponent">
        <label>
          Play against{' '}
          <select value={opponent} onChange={(e) => setOpponent(e.target.value)}>
            <option value="">a friend, on this screen</option>
            {bots.map((b) => <option key={b.id} value={b.id}>{b.name} bot</option>)}
          </select>
        </label>
        {bot && <button onClick={() => restart(1 - botSeat)}>{botSeat === 0 ? 'Let me begin' : `Let ${bot.name} begin`}</button>}
        {bot && <p>{said?.bot === bot && history.length > 1 ? thoughts(said) : `${bot.description}.`}</p>}
      </div>
      <Online game={game} />

      {view === '2d' ? (
        <Board2D game={game} state={onBoard} better={better} onPlay={play} />
      ) : (
        <ErrorBoundary message="3D isn't available in this browser. The 2D view has the same game.">
          <Suspense fallback={<p className="board-3d board-loading">Loading the 3D view...</p>}>
            <Board3D game={game} state={onBoard} better={better} onPlay={play} />
          </Suspense>
          <p className="game-help">Drag to turn the board. Scroll or pinch to zoom.</p>
        </ErrorBoundary>
      )}
      {over && reviewing && <Review game={game} states={history} shown={shown} onShow={setShown} />}
    </div>
  );
};

export default GamePage;
