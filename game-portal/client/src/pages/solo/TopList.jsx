import React from 'react';

/** Names and scores, best first. */
const TopList = ({ title, rows }) => (
  <section className="solo-top">
    <h2>{title}</h2>
    {rows.length === 0 ? <p>Nobody yet. The first place is free.</p> : (
      <ol>
        {rows.map((row, i) => <li key={i}><span>{row.username}</span><b>{row.score.toLocaleString()}</b></li>)}
      </ol>
    )}
    <p>The server plays every game again to check the score.</p>
  </section>
);

export default TopList;
