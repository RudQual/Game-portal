import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/** Turning and zooming with the mouse or a finger. */
const Controls = ({ nearest = 5, farthest = 30 }) => {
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
    controls.current.minDistance = nearest;
    controls.current.maxDistance = farthest;
    return () => controls.current.dispose();
  }, [camera, gl, nearest, farthest]);
  useFrame(() => controls.current?.update());
  return null;
};

export default Controls;
