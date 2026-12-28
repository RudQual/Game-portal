import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse, lengthOf } from '../robot/language.js';
import { readMap, play, judge, blocksOf } from '../robot/world.js';
import { levels } from '../robot/levels.js';

const ROOM = ['......', '.>....', '......', '.....E'];
const actions = (text, map = ROOM) => [...play(parse(text), readMap(map))].flatMap((step) => step.action || []);
const failsAt = (line, message, text) => assert.throws(() => actions(text), (error) => {
  assert.match(error.message, message);
  assert.equal(error.line, line, error.message);
  return true;
});

const SOLUTIONS = {
  'first-steps': 'move\ntake\nmove',
  corner: 'move\nmove\ntake\nturn right\nmove\nmove',
  'long-way': 'repeat 10:\n  move',
  stairs: 'repeat 3:\n  move\n  take\n  turn right\n  move\n  turn left\nmove',
  unknown: 'while not exit:\n  move',
  harvest: 'while not exit:\n  move\n  if star:\n    take',
  'own-command': 'to side:\n  repeat 4:\n    move\n  turn right\nside\ntake\nside\ntake\nside',
  'snake-path': 'while not exit:\n  if wall:\n    turn right\n    if wall:\n      turn left\n      turn left\n  move',
  maze: 'while not exit:\n  turn right\n  while wall:\n    turn left\n  move'
};

describe('levels', () => {
  for (const level of levels) {
    test(`${level.name} can be solved in ${level.par}`, () => {
      const { solved, length } = judge(SOLUTIONS[level.id], level);
      assert.equal(solved, true);
      assert.equal(length, level.par);
    });
    test(`${level.name}: the text to start with isn't a solution yet`, () => {
      let result;
      try { result = judge(level.start, level); } catch { return; }
      assert.equal(result.solved, false);
    });
  }

  test('knowing one map by heart is not enough', () => {
    const level = levels.find((l) => l.id === 'unknown');
    assert.deepEqual(judge('repeat 5:\n  move', level), { solved: false, map: 1, length: 2 });
    assert.deepEqual(judge('repeat 2:\n  move', level), { solved: false, map: 0, length: 2 });
  });
});

describe('language', () => {
  test('repeat, inside each other', () => {
    assert.equal(actions('repeat 2:\n  repeat 3:\n    turn left\n  turn right').join(), 'turn left,turn left,turn left,turn right,turn left,turn left,turn left,turn right');
    assert.deepEqual(actions('repeat 0:\n  move'), []);
  });

  test('while, if, else and not', () => {
    assert.equal(actions('while not wall:\n  move').length, 4);
    assert.deepEqual(actions('if wall:\n  move\nelse:\n  turn left\nturn right'), ['turn left', 'turn right']);
    assert.deepEqual(actions('if not wall:\n  move'), ['move']);
  });

  test('own commands can be used before they are explained, and use each other', () => {
    assert.deepEqual(actions('twice\nto twice:\n  one\n  one\nto one:\n  turn left'), ['turn left', 'turn left']);
  });

  test('an own command can use itself', () => {
    assert.equal(actions('to go:\n  if not wall:\n    move\n    go\ngo').length, 4);
  });

  test('comments, empty lines, capitals and tabs', () => {
    assert.deepEqual(actions('# hello\n\nRepeat 2:   # twice\n\tMove\n\n\tturn   left\n'), ['move', 'turn left', 'move', 'turn left']);
    assert.equal(lengthOf(parse('# hello\n\nmove # go\n')), 1);
    assert.deepEqual(actions(''), []);
  });

  test('mistakes are explained, with the right line', () => {
    failsAt(2, /don't know "jump"/, 'move\njump');
    failsAt(1, /: at the end/, 'repeat 3\n  move');
    failsAt(1, /goes below it/, 'repeat 3:\nmove');
    failsAt(1, /needs a number/, 'repeat many:\n  move');
    failsAt(1, /needs a number/, 'repeat 99999:\n  move');
    failsAt(1, /only check/, 'while hungry:\n  move');
    failsAt(1, /no "if"/, 'else:\n  move');
    failsAt(2, /too far to the right/, 'move\n    move');
    failsAt(3, /too far to the (left|right)/, 'repeat 2:\n    move\n  move');
    failsAt(1, /already means/, 'to move:\n  take');
    failsAt(3, /already is/, 'to a:\n  move\nto a:\n  move');
    failsAt(2, /left edge/, 'repeat 2:\n  to a:\n    move');
    failsAt(1, /can't have a :/, 'move:\n  move');
  });

  test('mistakes while running', () => {
    failsAt(2, /walked into a wall/, 'repeat 9:\n  move');
    failsAt(1, /no star/, 'take');
    failsAt(1, /never end/, 'while not wall:\n  turn left');
    failsAt(2, /keeps calling itself/, 'to a:\n  a\na');
  });

  test('names from JavaScript itself are not commands', () => {
    for (const name of ['constructor', '__proto__', 'tostring']) failsAt(1, /don't know/, name);
  });
});

test('what is drawn matches the map', () => {
  const blocks = blocksOf(readMap(['#*E', '.v.']));
  assert.deepEqual(blocks.map((b) => [b.kind, ...b.at]), [['wall', 0, 0, 0], ['star', 1, 0, 0], ['exit', 2, 0, 0], ['robot', 1, 1, 0]]);
  assert.equal(blocks.at(-1).text, '▼');
});
