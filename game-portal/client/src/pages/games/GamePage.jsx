import React, { Suspense, lazy, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { findGame } from '@shared/games/index.js';
import Board2D from './Board2D';
import ErrorBoundary from './ErrorBoundary';
import './games.css';

// The 3D library is large, so it's downloaded only when someone opens a 3D view
const Board3D = lazy(() => import('./Board3D'));

const GamePage = () => {
  const { id } = useParams();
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

const Game = ({ game }) => {
  // Every state since the start. The last one is what's on the board; undo just removes it.
  const [history, setHistory] = useState([game.newGame()]);
  const [view, setView] = useState('2d');

  const state = history[history.length - 1];
  const { over, winner } = game.result(state);

  const play = (x, y, z) => {
    const move = game.moveAt(x, y, z);
    if (!game.legalMoves(state).includes(move)) return;
    setHistory([...history, game.applyMove(state, move)]);
  };

  const status = winner !== null ? `${game.players[winner]} wins!`
    : over ? "It's a draw."
      : `${game.players[state.turn]}'s turn`;
  const shownPlayer = winner ?? (over ? null : state.turn);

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
        <button onClick={() => setHistory(history.slice(0, -1))} disabled={history.length === 1}>Undo</button>
        <button onClick={() => setHistory([game.newGame()])} disabled={history.length === 1}>New game</button>
      </div>

      {view === '2d' ? (
        <Board2D game={game} state={state} onPlay={play} />
      ) : (
        <ErrorBoundary message="3D isn't available in this browser. The 2D view has the same game.">
          <Suspense fallback={<p className="board-3d board-loading">Loading the 3D view...</p>}>
            <Board3D game={game} state={state} onPlay={play} />
          </Suspense>
          <p className="game-help">Drag to turn the board. Scroll or pinch to zoom.</p>
        </ErrorBoundary>
      )}
    </div>
  );
};

export default GamePage;
