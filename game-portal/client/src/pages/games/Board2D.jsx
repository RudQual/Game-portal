import React from 'react';

/** Draws any line game as flat boards: one for Connect Four, four side by side for 4x4x4. */
const Board2D = ({ game, state, better = null, locked = false, onPlay }) => {
  const [width, height, depth] = game.size;
  const legal = new Set(game.legalMoves(state));
  const winning = new Set(state.line);

  const label = (x, y, z, owner) => {
    const layer = depth > 1 ? `layer ${z + 1}, ` : '';
    return `${layer}column ${x + 1}, row ${height - y}: ${owner !== null ? game.players[owner] : game.indexOf(x, y, z) === better ? 'the better move' : 'empty'}`;
  };

  return (
    <div className="boards-2d">
      {Array.from({ length: depth }, (_, z) => (
        <section key={z} className="board-2d-wrap">
          {depth > 1 && <h2>Layer {z + 1}{z === 0 ? ' (front)' : z === depth - 1 ? ' (back)' : ''}</h2>}
          <div className={`board-2d ${game.gravity ? 'board-standing' : ''}`} style={{ '--columns': width }}>
            {Array.from({ length: width * height }, (_, n) => {
              const x = n % width;
              const y = height - 1 - Math.floor(n / width); // y = 0 is the bottom, so draw the top row first
              const index = game.indexOf(x, y, z);
              const owner = state.board[index];
              const classes = ['cell'];
              if (owner !== null) classes.push(`player-${owner}`);
              if (index === better) classes.push('cell-better');
              if (winning.has(index)) classes.push('cell-win');
              else if (index === state.lastCell) classes.push('cell-last');
              return (
                <button
                  key={index}
                  className={classes.join(' ')}
                  aria-label={label(x, y, z, owner)}
                  disabled={locked || !legal.has(game.moveAt(x, y, z))}
                  onClick={() => onPlay(x, y, z)}
                />
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};

export default Board2D;
