import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { BoxGeometry, Path, Shape } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const COLORS = ['#e5484d', '#f5c518'];
const LAYER_GAP = 1.6;       // extra room between layers, so the inside of the cube stays visible
const CLICK_TOLERANCE = 6;   // a pointer that moved further than this was turning the board

/** Turning and zooming with the mouse or a finger. */
const Controls = () => {
  const { camera, gl, size } = useThree();
  const controls = useRef(null);

  // On a tall, narrow screen (a phone) step back until the whole board fits
  const narrow = size.width > 0 ? Math.max(1, size.height / size.width / 0.95) : 1;
  useEffect(() => {
    camera.position.multiplyScalar(narrow);
    return () => { camera.position.divideScalar(narrow); };
  }, [camera, narrow]);

  useEffect(() => {
    controls.current = new OrbitControls(camera, gl.domElement);
    controls.current.enableDamping = true;
    controls.current.enablePan = false;
    controls.current.minDistance = 5;
    controls.current.maxDistance = 30;
    return () => controls.current.dispose();
  }, [camera, gl]);
  useFrame(() => controls.current?.update());
  return null;
};

/** One played piece. With `dropFrom` set, it falls into place. */
const Piece = ({ position, dropFrom, player, highlight, flat }) => {
  const mesh = useRef(null);
  const speed = useRef(0);
  const [x, y, z] = position;

  useFrame((_, seconds) => {
    const piece = mesh.current;
    if (!piece || piece.position.y <= y) return;
    const step = Math.min(seconds, 0.05);
    speed.current += 40 * step; // gravity
    piece.position.y = Math.max(y, piece.position.y - speed.current * step);
  });

  // Read once: later renders must not lift the piece back up
  const start = useRef([x, dropFrom ?? y, z]);
  return (
    <mesh ref={mesh} position={start.current} rotation={flat ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
      {flat ? <cylinderGeometry args={[0.44, 0.44, 0.22, 40]} /> : <sphereGeometry args={[0.36, 32, 24]} />}
      <meshStandardMaterial
        color={COLORS[player]}
        emissive={highlight ? COLORS[player] : '#000000'}
        emissiveIntensity={highlight ? 0.75 : 0}
        roughness={0.35}
      />
    </mesh>
  );
};

/** The blue Connect Four stand: a slab with round holes cut through it. */
const Stand = ({ width, height }) => {
  const shape = useMemo(() => {
    const [w, h] = [width / 2 + 0.1, height / 2 + 0.1];
    const slab = new Shape().moveTo(-w, -h).lineTo(w, -h).lineTo(w, h).lineTo(-w, h).closePath();
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        slab.holes.push(new Path().absarc(x - (width - 1) / 2, y - (height - 1) / 2, 0.4, 0, Math.PI * 2, true));
      }
    }
    return slab;
  }, [width, height]);

  return (
    <mesh position={[0, 0, -0.2]}>
      <extrudeGeometry args={[shape, { depth: 0.4, bevelEnabled: false, curveSegments: 24 }]} />
      <meshStandardMaterial color="#2a62b8" roughness={0.6} />
    </mesh>
  );
};

/** The outline of one layer, so it's clear which cells belong together. */
const LayerFrame = ({ width, height, z }) => {
  const box = useMemo(() => new BoxGeometry(width, height, 0.02), [width, height]);
  return (
    <lineSegments position={[0, 0, z]}>
      <edgesGeometry args={[box]} />
      <lineBasicMaterial color="#6f8aa3" />
    </lineSegments>
  );
};

/** An empty place that can be clicked: a whole column, or a single cell. */
const Target = ({ position, size, visible, player, onPick }) => {
  const [hover, setHover] = useState(false);
  useEffect(() => () => { document.body.style.cursor = ''; }, []);

  const setHovering = (value) => {
    setHover(value);
    document.body.style.cursor = value ? 'pointer' : '';
  };

  return (
    <mesh
      position={position}
      onPointerOver={(e) => { e.stopPropagation(); setHovering(true); }}
      onPointerOut={() => setHovering(false)}
      onClick={(e) => {
        e.stopPropagation(); // only the nearest target, not everything behind it
        if (e.delta <= CLICK_TOLERANCE) onPick();
      }}
    >
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={hover ? COLORS[player] : '#8fa3b5'}
        transparent
        opacity={hover ? (visible ? 0.8 : 0.25) : (visible ? 0.4 : 0)}
        depthWrite={false}
      />
    </mesh>
  );
};

/** Draws any line game in 3D, from the same state the 2D view uses. */
const Board3D = ({ game, state, onPlay }) => {
  const [width, height, depth] = game.size;
  const legal = new Set(game.legalMoves(state));
  const winning = new Set(state.line);

  // Board position -> place in the scene, with the middle of the board at 0, 0, 0
  const place = (x, y, z) => [
    x - (width - 1) / 2,
    y - (height - 1) / 2,
    ((depth - 1) / 2 - z) * LAYER_GAP
  ];

  const targets = [];
  if (game.gravity) {
    for (let z = 0; z < depth; z++) {
      for (let x = 0; x < width; x++) {
        if (!legal.has(game.moveAt(x, 0, z))) continue;
        const [px, , pz] = place(x, 0, z);
        targets.push({ key: `${x}-${z}`, at: [x, 0, z], position: [px, 0, pz], size: [0.98, height + 0.6, 0.8], visible: false });
      }
    }
  } else {
    for (const move of legal) {
      const at = game.positionOf(move);
      targets.push({ key: move, at, position: place(...at), size: [0.3, 0.3, 0.3], visible: true });
    }
  }

  return (
    <div className="board-3d">
      <Canvas camera={{ position: depth > 1 ? [5.6, 3.8, 8] : [2.5, 2, 9], fov: 45 }} dpr={[1, 2]}>
        <color attach="background" args={['#18222d']} />
        <ambientLight intensity={1.1} />
        <directionalLight position={[5, 8, 7]} intensity={2.2} />
        <directionalLight position={[-6, -2, -5]} intensity={0.7} />
        <Controls />

        {game.gravity
          ? <Stand width={width} height={height} />
          : Array.from({ length: depth }, (_, z) => (
            <LayerFrame key={z} width={width} height={height} z={place(0, 0, z)[2]} />
          ))}

        {state.board.map((player, index) => {
          if (player === null) return null;
          const position = place(...game.positionOf(index));
          return (
            <Piece
              key={index}
              position={position}
              // Only the newest piece falls; the others are already in place when the view opens
              dropFrom={game.gravity && index === state.lastCell ? height / 2 + 0.8 : undefined}
              player={player}
              highlight={winning.has(index)}
              flat={game.gravity}
            />
          );
        })}

        {targets.map((t) => (
          <Target key={t.key} position={t.position} size={t.size} visible={t.visible}
            player={state.turn} onPick={() => onPlay(...t.at)} />
        ))}
      </Canvas>
    </div>
  );
};

export default Board3D;
