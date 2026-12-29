import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { findSoloGame } from '@shared/games/solo/index.js';
import api from '../../utils/api';
import SoloPage from './SoloPage';
import TopList from './TopList';

const timeLeft = (end) => {
  const minutes = Math.max(0, Math.ceil((new Date(end) - Date.now()) / 60_000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
};

/** The game of the day: one game, one try, the same for everybody. */
const DailyPage = () => {
  const [daily, setDaily] = useState(null);
  const [mine, setMine] = useState(null);
  const [run, setRun] = useState(null);   // the try that is being played
  const [problem, setProblem] = useState('');
  const loggedIn = !!localStorage.getItem('token');

  const load = useCallback(async () => {
    try {
      const [today, me] = await Promise.all([api.get('/runs/daily'), loggedIn ? api.get('/runs/daily/mine') : null]);
      setDaily(today.data);
      setMine(me && me.data);
      setProblem('');
    } catch (err) {
      setProblem(err.response?.data?.message || 'The server didn\'t answer. The game of the day needs it.');
    }
  }, [loggedIn]);
  useEffect(() => { load(); }, [load]);

  const start = async () => {
    try {
      setRun((await api.post('/runs/daily')).data);
    } catch (err) {
      await load();
      setProblem(err.response?.data?.message || 'The server didn\'t answer. Your try isn\'t used up.');
    }
  };

  const top = daily && <TopList title="Today's best" rows={daily.top} />;
  if (run) return <SoloPage game={findSoloGame(run.game)} daily={run} onSaved={load}>{top}</SoloPage>;

  const game = daily && findSoloGame(daily.game);
  const { today, streak = 0 } = mine || {};
  return (
    <div className="game-page">
      <header className="game-top">
        <Link to="/">← All games</Link>
        <h1>Game of the day</h1>
        <p>Everybody plays the same game today, and has one try.</p>
      </header>
      {problem && <p className="solo-note" role="alert">{problem}</p>}
      {daily && (
        <section className="daily">
          <h2>{game.name}</h2>
          <p>{game.description}</p>
          <p>Next game in {timeLeft(daily.endsAt)}.{streak > 0 && ` You played ${streak} ${streak === 1 ? 'day' : 'days'} in a row.`}</p>
          {!loggedIn && <p><Link to="/login">Log in</Link> to play it.</p>}
          {loggedIn && mine && !today && <button onClick={start}>Start my try</button>}
          {today?.status === 'finished' && <p><b>You got {today.score.toLocaleString()} points today.</b></p>}
          {today && today.status !== 'finished' && <p>Your try for today is used up.</p>}
          {today && <p><Link to={`/games/${game.id}`}>Practise {game.name}</Link> until then.</p>}
        </section>
      )}
      {top}
    </div>
  );
};

export default DailyPage;
