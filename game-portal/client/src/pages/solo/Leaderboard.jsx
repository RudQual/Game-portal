import React, { useEffect, useState } from 'react';
import api from '../../utils/api';

/** The ten best players of a game. `version` changes when there may be a new score. */
const Leaderboard = ({ game, version }) => {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let current = true;
    api.get(`/runs/top/${game.id}`).then((res) => { if (current) setRows(res.data); }).catch(() => {});
    return () => { current = false; };
  }, [game, version]);

  if (!rows) return null; // the game works without a server
  return (
    <section className="solo-top">
      <h2>Best players</h2>
      {rows.length === 0 ? <p>Nobody yet. The first place is free.</p> : (
        <ol>
          {rows.map((row, i) => <li key={i}><span>{row.username}</span><b>{row.score.toLocaleString()}</b></li>)}
        </ol>
      )}
      <p>The server plays every game again to check the score.</p>
    </section>
  );
};

export default Leaderboard;
