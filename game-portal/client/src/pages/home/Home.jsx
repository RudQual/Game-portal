import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { games } from '@shared/games/index.js';
import { soloGames } from '@shared/games/solo/index.js';
import api from '../../utils/api';
import './Home.css';

const Home = () => {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!localStorage.getItem('token')) return;

    api.get('/users/profile')
      .then((res) => setUser(res.data))
      .catch((err) => {
        // An expired login is useless, so forget it. Keep it if the server is just unreachable.
        if (err.response?.status === 401) localStorage.removeItem('token');
      });
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  return (
    <div className="home-container">
      <header className="home-header">
        <div className="logo">Game Portal</div>
        <div className="user-section">
          {user ? (
            <>
              <span className="user-info">
                Welcome, {user.username}
                {user.isAdmin && <span className="admin-tag">Admin</span>}
              </span>
              {user.isAdmin && <button onClick={() => navigate('/admin/quiz')}>Manage quiz</button>}
              <button className="logout-btn" onClick={handleLogout}>Logout</button>
            </>
          ) : (
            <>
              <button onClick={() => navigate('/login')}>Login</button>
              <button onClick={() => navigate('/signup')}>Signup</button>
            </>
          )}
        </div>
      </header>

      <main className="home-content">
        <h1>Pick a game</h1>
        <ul className="game-list">
          <li>
            <Link to="/daily" className="game-card game-card-daily">
              <h2>Game of the day</h2>
              <p>Everybody plays the same game, with one try. Come back tomorrow for the next one.</p>
              <span className="game-card-note">1 player, its own leaderboard, log in to play</span>
            </Link>
          </li>
          {games.map((game) => (
            <li key={game.id}>
              <Link to={`/games/${game.id}`} className="game-card">
                <h2>{game.name}</h2>
                <p>{game.description}</p>
                <span className="game-card-note">2 players, online or here, or a bot. 2D or 3D</span>
              </Link>
            </li>
          ))}
          {soloGames.map((game) => (
            <li key={game.id}>
              <Link to={`/games/${game.id}`} className="game-card">
                <h2>{game.name}</h2>
                <p>{game.description}</p>
                <span className="game-card-note">1 player, 2D or 3D{game.ranked && ', leaderboard'}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link to="/robot" className="game-card">
              <h2>Robot Coder</h2>
              <p>Write small programs that steer a robot. The last one gets out of any maze.</p>
              <span className="game-card-note">1 player, 9 levels</span>
            </Link>
          </li>
          <li>
            <Link to={user ? '/quiz/play' : '/login'} className="game-card">
              <h2>Code Quiz</h2>
              <p>Programming questions with a timer. Three in a row earns a bonus.</p>
              <span className="game-card-note">{user ? 'Up to 50 points a day' : 'Log in to play'}</span>
            </Link>
          </li>
        </ul>
      </main>
    </div>
  );
};

export default Home;
