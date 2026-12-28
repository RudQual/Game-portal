import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { levels } from '@shared/robot/levels.js';
import { lengthOf, parse } from '@shared/robot/language.js';
import { blocksOf, isSolved, play, readMap } from '@shared/robot/world.js';
import ErrorBoundary from '../games/ErrorBoundary';
import SoloBoard2D from '../solo/SoloBoard2D';
import '../games/games.css';
import '../solo/solo.css';
import './robot.css';

const SoloBoard3D = lazy(() => import('../solo/SoloBoard3D'));

const SPEEDS = { Slow: 600, Normal: 220, Fast: 50 }; // ms per step
const STORE = 'robot-coder'; // { programs: { level: text }, solved: { level: length } }

const load = () => {
  try { return { programs: {}, solved: {}, ...JSON.parse(localStorage.getItem(STORE)) }; } catch { return { programs: {}, solved: {} }; }
};

const RobotPage = () => {
  const [saved, setSaved] = useState(load);
  const [index, setIndex] = useState(() => Math.max(0, levels.findIndex((l) => !(l.id in load().solved))));
  const level = levels[index];
  const text = saved.programs[level.id] ?? level.start;

  const [map, setMap] = useState(0);            // which map of the level is shown
  const [world, setWorld] = useState(() => readMap(level.maps[0]));
  const [line, setLine] = useState(null);       // the line that is running
  const [message, setMessage] = useState(null); // { good, text, line }
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState('Normal');
  const [view, setView] = useState('2d');
  const steps = useRef(null);                   // the program, waiting for its next step
  const area = useRef(null);
  const numbers = useRef(null);

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* full or blocked: just not kept */ }
  }, [saved]);

  const showMap = (n, of = level) => {
    steps.current = null;
    setMap(n);
    setWorld(readMap(of.maps[n]));
    setLine(null);
  };
  const reset = () => { setRunning(false); setMessage(null); showMap(0); };
  const openLevel = (n) => { setIndex(n); setRunning(false); setMessage(null); showMap(0, levels[n]); };
  const write = (value) => {
    setSaved((s) => ({ ...s, programs: { ...s.programs, [level.id]: value } }));
    if (steps.current || message) reset(); // what runs has to be what you see
  };

  const fail = (error) => {
    if (!('line' in error)) throw error; // a mistake of mine, not of the player
    setRunning(false);
    steps.current = null;
    setLine(null);
    setMessage({ good: false, text: `Line ${error.line}: ${error.message}.`, line: error.line });
  };

  /** Does one step. At the end of a map it checks the result and goes to the next map. */
  const step = () => {
    try {
      const program = parse(text);
      if (!steps.current) {
        setMessage(null);
        const start = readMap(level.maps[map]);
        setWorld(start);
        steps.current = { left: play(program, start), world: start };
      }
      const { done, value } = steps.current.left.next();
      if (!done) {
        steps.current.world = value.world;
        setWorld(value.world);
        setLine(value.line);
        return;
      }
      const solved = isSolved(steps.current.world);
      steps.current = null;
      setLine(null);
      if (!solved) {
        setRunning(false);
        const { stars } = world;
        setMessage({ good: false, text: `The program ended, but ${stars.length ? `${stars.length} ${stars.length === 1 ? 'star is' : 'stars are'} left` : 'the robot isn\'t at the exit'}${level.maps.length > 1 ? ` on map ${map + 1}` : ''}.` });
      } else if (map + 1 < level.maps.length) {
        showMap(map + 1);
      } else {
        setRunning(false);
        const length = lengthOf(program);
        const before = saved.solved[level.id];
        setSaved((s) => ({ ...s, solved: { ...s.solved, [level.id]: Math.min(length, before ?? Infinity) } }));
        setMessage({ good: true, text: `Solved with ${length} commands. ${length > level.par ? `It can be done with ${level.par}.` : length === level.par ? 'That\'s as short as our own solution.' : 'That\'s shorter than our own solution!'}` });
      }
    } catch (error) { fail(error); }
  };

  const stepRef = useRef(step);
  useEffect(() => { stepRef.current = step; });
  useEffect(() => {
    if (!running) return undefined;
    const clock = setInterval(() => stepRef.current(), SPEEDS[speed]);
    return () => clearInterval(clock);
  }, [running, speed]);

  const start = () => {
    if (!steps.current) { setMessage(null); showMap(0); }
    setRunning(true);
  };

  /** Tab moves the line to the right, and Enter keeps it there. Escape, then Tab leaves the text. */
  const leaving = useRef(false);
  const onKeyDown = (e) => {
    if (e.key === 'Escape') { leaving.current = true; return; }
    const { selectionStart: from, selectionEnd: to, value } = e.target;
    let insert = null;
    if (e.key === 'Tab' && !e.shiftKey && !leaving.current) insert = '    ';
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      const current = value.slice(value.lastIndexOf('\n', from - 1) + 1, from);
      insert = `\n${current.match(/^ */)[0]}${/:\s*$/.test(current) ? '    ' : ''}`;
    }
    leaving.current = false;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); start(); return; }
    if (insert === null) return;
    e.preventDefault();
    write(value.slice(0, from) + insert + value.slice(to));
    requestAnimationFrame(() => area.current?.setSelectionRange(from + insert.length, from + insert.length));
  };

  const board = { game: { id: 'robot', size: world.size }, blocks: blocksOf(world) };
  const marked = line ?? message?.line;

  return (
    <div className="game-page robot-page">
      <header className="game-top">
        <Link to="/">← All games</Link>
        <h1>Robot Coder</h1>
        <p>Write a small program that takes every star and stops at the red exit.</p>
      </header>

      <nav className="robot-levels" aria-label="Levels">
        {levels.map((l, n) => (
          <button key={l.id} aria-current={n === index} onClick={() => openLevel(n)}>
            {n + 1}. {l.name}{l.id in saved.solved && <span aria-label="solved"> ✓</span>}
          </button>
        ))}
      </nav>

      <div className="robot-columns">
        <section>
          <p className="robot-task">{level.text}</p>
          <div className="robot-editor">
            <div className="robot-lines" ref={numbers} aria-hidden="true">
              {text.split('\n').map((_, i) => <div key={i} className={i + 1 === marked ? (message && !message.good ? 'wrong' : 'now') : ''}>{i + 1}</div>)}
            </div>
            <textarea
              ref={area} value={text} spellCheck={false} aria-label="Your program" wrap="off"
              onChange={(e) => write(e.target.value)} onKeyDown={onKeyDown}
              onScroll={(e) => { numbers.current.scrollTop = e.target.scrollTop; }}
            />
          </div>
          <div className="game-bar">
            {running ? <button onClick={() => setRunning(false)}>Pause</button> : <button className="robot-run" onClick={start}>Run</button>}
            <button onClick={() => { setRunning(false); step(); }}>One step</button>
            <button onClick={reset}>Reset</button>
            <label>Speed <select value={speed} onChange={(e) => setSpeed(e.target.value)}>{Object.keys(SPEEDS).map((s) => <option key={s}>{s}</option>)}</select></label>
          </div>
          <p className={`robot-message ${message?.good ? 'good' : ''}`} role="status">{message?.text}</p>
          {message?.good && index + 1 < levels.length && <button className="robot-run" onClick={() => openLevel(index + 1)}>Next level</button>}
          <details>
            <summary>All commands</summary>
            <pre>{`move
turn left
turn right
take              take the star here

repeat 3:         three times
    move
while not wall:   as long as there is no wall ahead
    move
if star:          wall, star or exit
    take
else:
    move

to corner:        your own command
    move
    turn right
corner            use it

# a note for yourself`}</pre>
          </details>
        </section>

        <section>
          <div className="game-bar">
            <p className="game-status">{level.maps.length > 1 ? `Map ${map + 1} of ${level.maps.length}` : 'Map'}</p>
            <div className="view-switch" role="group" aria-label="View">
              {['2d', '3d'].map((option) => (
                <button key={option} aria-pressed={view === option} onClick={() => setView(option)}>{option.toUpperCase()}</button>
              ))}
            </div>
          </div>
          {view === '2d' ? <SoloBoard2D {...board} /> : (
            <ErrorBoundary message="3D isn't available in this browser. The 2D view shows the same map.">
              <Suspense fallback={<p className="board-3d board-loading">Loading the 3D view...</p>}>
                <SoloBoard3D key={`${level.id}${map}`} {...board} />
              </Suspense>
            </ErrorBoundary>
          )}
        </section>
      </div>
    </div>
  );
};

export default RobotPage;
