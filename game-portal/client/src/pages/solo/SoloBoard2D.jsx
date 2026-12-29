import React from 'react';
import { lookOf } from './looks';

/** For screen readers, which can't see colors. */
const nameOf = ({ kind, text }) => {
  if (kind === 'lamp-on' || kind === 'lamp-off') return `lamp ${kind === 'lamp-on' ? 'on' : 'off'}${text ? ', part of the solution' : ''}`;
  if (kind === 'closed') return text ? 'flag' : 'closed';
  if (kind === 'mine' || kind === 'exploded') return 'mine';
  return text ? `${text} mines around it` : 'empty';
};

/** Draws any solo game from above. A game with several layers gets one board for each. */
const SoloBoard2D = ({ game, blocks, onPick }) => {
  const [width, height, depth] = game.size;
  const at = new Map(blocks.map((block) => [block.at.join(), block]));

  const cell = (x, y, z) => {
    const block = at.get([x, y, z].join());
    const [background, color] = block ? lookOf(block.kind) : [];
    const props = {
      className: `solo-cell ${block?.fresh ? 'solo-fresh' : ''}`,
      style: { background, color }
    };
    if (!onPick) return <div key={`${x},${y}`} {...props}>{block?.text}</div>;
    return (
      <button
        key={`${x},${y}`}
        {...props}
        aria-label={`Column ${x + 1}, row ${y + 1}: ${nameOf(block)}`}
        onClick={() => onPick([x, y, z], false)}
        onContextMenu={(e) => { e.preventDefault(); onPick([x, y, z], true); }}
      >
        {block.text}
      </button>
    );
  };

  return (
    <div className="solo-layers">
      {Array.from({ length: depth }, (_, z) => (
        <section key={z}>
          {depth > 1 && <h2>Layer {z + 1}{z === 0 ? ' (bottom)' : z === depth - 1 ? ' (top)' : ''}</h2>}
          <div className={`solo-board solo-${game.id}`} style={{ '--columns': width, '--rows': height }}>
            {Array.from({ length: width * height }, (_, n) => cell(n % width, Math.floor(n / width), z))}
          </div>
        </section>
      ))}
    </div>
  );
};

export default SoloBoard2D;
