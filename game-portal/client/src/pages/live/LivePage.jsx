import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { findGame } from '@shared/games/index.js';
import Board2D from '../games/Board2D';
import ErrorBoundary from '../games/ErrorBoundary';
import Review from '../games/Review';
import useMatch from './useMatch';
import '../games/games.css';

const Board3D = lazy(() => import('../games/Board3D'));

/** Seconds until `end`, counted by the browser between two messages from the server. */
const useCountdown = (end) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!end) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [end]);
  return end ? Math.max(0, Math.ceil((end - now) / 1000)) : null;
};
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** One sentence about how the match stands, for this player or for somebody who watches. */
const describe = ({ match, turn, names }) => {
  const { status, you, winner, reason } = match;
  if (status === 'waiting') return you === null ? `${names.find(Boolean)} is waiting for an opponent` : 'Waiting for your opponent…';
  if (status === 'playing') return turn === you ? 'Your turn' : `${names[turn]}'s turn`;
  if (reason === 'cancelled') return 'This invitation was taken back.';
  if (reason === 'moved') return 'Taking you to your game…';
  if (winner === null) return "It's a draw.";
  const loser = you === 1 - winner ? 'you' : names[1 - winner];
  const why = reason === 'time' ? ` The time of ${loser === 'you' ? 'your' : `${loser}'s`} move ran out.` : reason === 'resigned' ? ` ${loser === 'you' ? 'You' : loser} gave up.` : '';
  return `${winner === you ? 'You win!' : `${names[winner]} wins!`}${why}`;
};

const Invitation = ({ code }) => {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/live/${code}`;
  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  };
  return (
    <div className="live-invite">
      <label htmlFor="invite">Send this link to a friend. Whoever opens it first can join.</label>
      <div>
        <input id="invite" readOnly value={link} onFocus={(e) => e.target.select()} />
        <button onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
      </div>
    </div>
  );
};

const LivePage = () => {
  const code = useParams().code.toUpperCase();
  const here = useLocation().pathname;
  if (!localStorage.getItem('token')) {
    return (
      <div className="game-page">
        <p>You need an account to play online. <Link to="/login" state={{ from: here }}>Log in</Link> or <Link to="/signup">sign up</Link>.</p>
      </div>
    );
  }
  return <Match key={code} code={code} />;
};

const Match = ({ code }) => {
  const { match, connected, problem, act } = useMatch(code);
  const [view, setView] = useState('2d');
  const [sending, setSending] = useState(null); // { move, seen }: shown at once, the server confirms it
  const [reviewing, setReviewing] = useState(false);
  const [shown, setShown] = useState(null);
  const seconds = useCountdown(match?.endsAt);
  const navigate = useNavigate();

  const game = match && findGame(match.game);
  const { you, status, next } = match || {};
  const waitingToSend = sending && match && match.moves.length === sending.seen;

  // Every board since the start, worked out from the moves with the same rules as on the server
  const moves = match && [...match.moves, ...(waitingToSend ? [sending.move] : [])].join(); // text, so that equal lists are equal
  const states = useMemo(() => {
    if (!game) return [];
    const boards = [game.newGame()];
    for (const move of moves ? moves.split(',') : []) boards.push(game.applyMove(boards.at(-1), Number(move)));
    return boards;
  }, [game, moves]);

  const moved = match?.reason === 'moved';
  useEffect(() => { if (moved) navigate(`/live/${next}`, { replace: true }); }, [moved, next, navigate]);

  const state = states.at(-1);
  const yourTurn = status === 'playing' && state.turn === you && !waitingToSend;
  useEffect(() => {
    const title = document.title;
    if (yourTurn) document.title = 'Your turn! Game Portal';
    return () => { document.title = title; };
  }, [yourTurn]);

  if (!match) {
    return (
      <div className="game-page">
        <p role="status">{problem || 'Connecting…'}</p>
        <Link to="/">All games</Link>
      </div>
    );
  }

  const names = match.players;
  const play = async (x, y, z) => {
    const move = game.moveAt(x, y, z);
    if (!yourTurn || shown || !game.legalMoves(state).includes(move)) return;
    const seen = match.moves.length;
    setSending({ move, seen });
    await act('/moves', { move, seen });
    setSending(null);
  };
  const goTo = async (path) => {
    const other = await act(path);
    if (other && other.code !== code) navigate(`/live/${other.code}`);
  };

  const onBoard = shown ? states[shown.index - 1] : state;
  const better = shown ? game.landingCell(onBoard, shown.better) : null;
  const turn = shown ? shown.player : status === 'over' ? match.winner : state.turn;
  const played = status === 'over' && states.length > 1;

  return (
    <div className="game-page">
      <header className="game-top">
        <Link to="/">← All games</Link>
        <h1>{game.name}, online</h1>
        <p>{names.map((name, seat) => `${name || 'free seat'}${seat === you ? ' (you)' : ''} is ${game.players[seat]}`).join(', ')}. {you === null && 'You are watching.'}</p>
      </header>

      <div className="game-bar">
        <p className="game-status" role="status">
          {turn !== null && status !== 'waiting' && <span className={`piece-dot player-${turn}`} aria-hidden="true" />}
          {shown ? `Before move ${shown.index}` : describe({ match, turn: state.turn, names })}
        </p>
        {seconds !== null && <span className={`live-clock ${seconds <= 15 ? 'live-clock-low' : ''}`} role="timer" aria-label="Time for this move">{clock(seconds)}</span>}
        <div className="view-switch" role="group" aria-label="View">
          {['2d', '3d'].map((option) => (
            <button key={option} aria-pressed={view === option} onClick={() => setView(option)}>{option.toUpperCase()}</button>
          ))}
        </div>
        {status === 'waiting' && you === null && <button className="live-main" onClick={() => act('/join')}>Join the game</button>}
        {status === 'waiting' && you !== null && <button onClick={() => act('/resign')}>Cancel</button>}
        {status === 'playing' && you !== null && <button onClick={() => window.confirm('Give up this game?') && act('/resign')}>Give up</button>}
        {played && !reviewing && <button onClick={() => setReviewing(true)}>Review</button>}
        {shown && <button onClick={() => setShown(null)}>Back to the end</button>}
        {status === 'over' && you !== null && names.every(Boolean) && <button className="live-main" onClick={() => goTo('/rematch')}>{next ? 'Accept rematch' : 'Rematch'}</button>}
      </div>

      {!connected && <p className="live-note" role="status">Connection lost. Trying again…</p>}
      {problem && <p className="live-note" role="alert">{problem}</p>}
      {status === 'over' && next && you !== null && <p className="live-note" role="status">{names[1 - you]} wants a rematch.</p>}
      {status === 'waiting' && you !== null && !match.open && <Invitation code={code} />}
      {status === 'waiting' && you !== null && match.open && <p className="live-note">You play the next person who looks for an opponent. Keep this page open.</p>}

      {view === '2d' ? (
        <Board2D game={game} state={onBoard} better={better} locked={!yourTurn} onPlay={play} />
      ) : (
        <ErrorBoundary message="3D isn't available in this browser. The 2D view has the same game.">
          <Suspense fallback={<p className="board-3d board-loading">Loading the 3D view...</p>}>
            <Board3D game={game} state={onBoard} better={better} onPlay={play} />
          </Suspense>
          <p className="game-help">Drag to turn the board. Scroll or pinch to zoom.</p>
        </ErrorBoundary>
      )}
      {played && reviewing && <Review game={game} states={states} shown={shown} onShow={setShown} />}
    </div>
  );
};

export default LivePage;
