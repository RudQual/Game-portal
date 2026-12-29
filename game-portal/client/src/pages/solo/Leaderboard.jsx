import React, { useEffect, useState } from 'react';
import api from '../../utils/api';
import TopList from './TopList';

/** The ten best players of a game. `version` changes when there may be a new score. */
const Leaderboard = ({ game, version }) => {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let current = true;
    api.get(`/runs/top/${game.id}`).then((res) => { if (current) setRows(res.data); }).catch(() => {});
    return () => { current = false; };
  }, [game, version]);

  return rows && <TopList title="Best players" rows={rows} />; // the game works without a server
};

export default Leaderboard;
