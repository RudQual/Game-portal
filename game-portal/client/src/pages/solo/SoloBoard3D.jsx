import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { BoxGeometry, CanvasTexture } from 'three';
import Controls from '../games/Controls';
import { lookOf } from './looks';

const CLICK_TOLERANCE = 6; // a pointer that moved further than this was turning the board

/** Text can't be drawn in 3D directly: it's painted on a small picture that lies on the block. */
const Label = ({ text, color, y }) => {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const pen = canvas.getContext('2d');
    pen.fillStyle = color;
    pen.font = `bold ${text.length > 3 ? 42 : text.length > 1 ? 56 : 84}px sans-serif`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(text, 64, 70);
    return new CanvasTexture(canvas);
  }, [text, color]);
  useEffect(() => () => texture.dispose(), [texture]); // the graphics card doesn't clean up by itself

  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[0.86, 0.86]} />
      <meshBasicMaterial map={texture} transparent />
    </mesh>
  );
};

const Block = ({ block, place, onPick }) => {
  const { at, kind, text, tall, fresh } = block;
  const [background, color] = lookOf(kind);
  const group = useRef(null);
  const [x, floor, z] = place(at);

  // A new tile grows out of the board
  useFrame((_, seconds) => {
    if (group.current && group.current.scale.y < 1) group.current.scale.setScalar(Math.min(1, group.current.scale.y + seconds * 7));
  });
  const start = useRef(fresh ? 0.1 : 1);

  const pick = (other) => (e) => {
    e.stopPropagation(); // only the nearest block, not everything behind it
    if (e.delta <= CLICK_TOLERANCE) onPick(at, other);
  };
  return (
    <group ref={group} position={[x, floor, z]} scale={start.current}>
      <mesh position={[0, tall / 2, 0]} onClick={onPick && pick(false)} onContextMenu={onPick && pick(true)}>
        <boxGeometry args={[0.92, tall, 0.92]} />
        <meshStandardMaterial color={background} roughness={0.5} />
      </mesh>
      {text && <Label text={text} color={color} y={tall + 0.01} />}
    </group>
  );
};

/** The outline of the cube that the snake lives in. */
const Outline = ({ size }) => {
  const box = useMemo(() => new BoxGeometry(...size), [size]);
  return (
    <lineSegments>
      <edgesGeometry args={[box]} />
      <lineBasicMaterial color="#8fb0cc" />
    </lineSegments>
  );
};

/** Draws any solo game in 3D, from the same blocks the 2D view uses. */
const SoloBoard3D = ({ game, blocks, onPick }) => {
  const [width, height, depth] = game.size;
  const cube = depth > 1;
  const bottom = cube ? -depth / 2 : 0;
  // A place on the board -> a place in the scene. Up is y there, and the middle is 0, 0, 0.
  const place = ([x, y, z]) => [x - (width - 1) / 2, bottom + z, y - (height - 1) / 2];
  const far = Math.max(width, height);

  return (
    <div className="board-3d" onContextMenu={(e) => e.preventDefault()}>
      <Canvas camera={{ position: cube ? [far * 0.8, far * 0.9, far * 1.5] : [0, far * 1.05, far * 0.8], fov: 45, far: 200 }} dpr={[1, 2]}>
        <color attach="background" args={['#18222d']} />
        <ambientLight intensity={1.2} />
        <directionalLight position={[6, 12, 8]} intensity={2.2} />
        <directionalLight position={[-8, 4, -6]} intensity={0.6} />
        <Controls nearest={3} farthest={far * 4} />
        {cube
          ? <Outline size={[width, depth, height]} />
          : (
            <mesh position={[0, -0.1, 0]}>
              <boxGeometry args={[width + 0.3, 0.2, height + 0.3]} />
              <meshStandardMaterial color="#2c3e50" roughness={0.9} />
            </mesh>
          )}
        {/* In the cube, the shadow of head and food on the floor shows where they are */}
        {cube && blocks.filter((b) => b.kind !== 'snake').map((b) => {
          const [x, , z] = place(b.at);
          return (
            <mesh key={b.kind} position={[x, bottom, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.9, 0.9]} />
              <meshBasicMaterial color={lookOf(b.kind)[0]} transparent opacity={0.45} />
            </mesh>
          );
        })}
        {blocks.map((block) => <Block key={`${block.at}${block.fresh ? block.text : ''}`} block={block} place={place} onPick={onPick} />)}
      </Canvas>
    </div>
  );
};

export default SoloBoard3D;
