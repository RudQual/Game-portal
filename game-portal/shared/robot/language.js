// shared/robot/language.js: a tiny programming language for a robot, and the program that runs it.
//
//   repeat 3:
//       move
//   while not wall:
//       move
//   if star: ... else: ...
//   to corner:          <- a command of your own
//       move
//       turn right
//   corner              <- using it
//
// Three steps, like in every language:
//   1. lines   text -> lines with an indentation and words
//   2. parse   lines -> a tree: "repeat" holds the commands that belong to it
//   3. run     walks through the tree and tells the robot what to do, one action at a time

export class RobotError extends Error {
  constructor(message, line) {
    super(message);
    this.line = line;
  }
}

const ACTIONS = ['move', 'turn left', 'turn right', 'take'];
const SENSORS = ['wall', 'star', 'exit'];
const WORDS = ['repeat', 'while', 'if', 'else', 'to', 'not', 'move', 'turn', 'take', ...SENSORS];
const MOST_REPEATS = 1000;
const MOST_CALLS = 200; // a command that calls itself for ever must not crash the page

// ---- 1. Lines ----

const readLines = (text) => text.split('\n').flatMap((raw, i) => {
  const code = raw.replace(/#.*/, '').replace(/\t/g, '    ').trimEnd();
  const content = code.trim();
  if (!content) return [];
  const block = content.endsWith(':');
  const words = (block ? content.slice(0, -1) : content).trim().toLowerCase().split(/\s+/);
  return [{ line: i + 1, indent: code.length - code.trimStart().length, words, block }];
});

// ---- 2. Parse ----

/** "wall", "not star" */
const parseCondition = (words, line) => {
  const not = words[0] === 'not';
  const [sensor, ...rest] = not ? words.slice(1) : words;
  if (!SENSORS.includes(sensor) || rest.length) {
    throw new RobotError(`I can only check ${SENSORS.join(', ')}, or "not" and one of them`, line);
  }
  return { sensor, not };
};

/** @returns the tree: { main: [commands], own: Map of name -> commands } */
export const parse = (text) => {
  const lines = readLines(text);
  const own = new Map();
  let next = 0;

  const parseLine = (depth) => {
    const { line, words, block, indent } = lines[next++];
    const [first, ...rest] = words;
    const text = words.join(' ');

    /** The commands that are further to the right than this line. */
    const body = () => {
      if (!block) throw new RobotError(`Put a : at the end of "${text}"`, line);
      if (!lines[next] || lines[next].indent <= indent) throw new RobotError(`What belongs to "${text}" goes below it, moved to the right`, line);
      return parseBlock(lines[next].indent, depth + 1);
    };

    if (first === 'repeat') {
      const times = Number(rest[0]);
      if (rest.length !== 1 || !/^\d+$/.test(rest[0]) || times > MOST_REPEATS) throw new RobotError(`"repeat" needs a number up to ${MOST_REPEATS}, like: repeat 3:`, line);
      return { type: 'repeat', line, times, body: body() };
    }
    if (first === 'while') return { type: 'while', line, condition: parseCondition(rest, line), body: body() };
    if (first === 'if') {
      const command = { type: 'if', line, condition: parseCondition(rest, line), body: body(), otherwise: [] };
      const after = lines[next];
      if (after && after.indent === indent && after.words[0] === 'else') {
        next++;
        if (!after.block || after.words.length > 1) throw new RobotError('Write it like this: else:', after.line);
        if (!lines[next] || lines[next].indent <= indent) throw new RobotError('What belongs to "else" goes below it, moved to the right', after.line);
        command.otherwise = parseBlock(lines[next].indent, depth + 1);
      }
      return command;
    }
    if (first === 'else') throw new RobotError('This "else" has no "if" above it', line);
    if (first === 'to') {
      const [name] = rest;
      if (rest.length !== 1 || !/^[a-z][a-z0-9_-]*$/.test(name)) throw new RobotError('Give your command one word as a name, like: to corner:', line);
      if (WORDS.includes(name)) throw new RobotError(`"${name}" already means something. Choose another name`, line);
      if (own.has(name)) throw new RobotError(`There already is a command "${name}"`, line);
      if (depth) throw new RobotError('Make your own commands at the left edge, not inside something else', line);
      own.set(name, null); // known from here on, so it can use itself
      own.set(name, body());
      return null;
    }
    if (block) throw new RobotError(`"${text}" can't have a : after it`, line);
    if (ACTIONS.includes(text)) return { type: 'action', line, action: text };
    return { type: 'call', line, name: text };
  };

  const parseBlock = (indent, depth) => {
    const commands = [];
    while (next < lines.length && lines[next].indent >= indent) {
      if (lines[next].indent > indent) throw new RobotError('This line is too far to the right', lines[next].line);
      const command = parseLine(depth);
      if (command) commands.push(command);
    }
    // Moved back to the left, but not to a place where a block started
    if (depth === 0 && next < lines.length) throw new RobotError('This line is too far to the left', lines[next].line);
    return commands;
  };

  const main = lines.length ? parseBlock(lines[0].indent, 0) : [];

  // Names can be used before they are explained, so they are checked at the end
  const check = (commands) => commands.forEach((command) => {
    if (command.type === 'call' && !own.has(command.name)) {
      throw new RobotError(`I don't know "${command.name}". I know: ${ACTIONS.join(', ')}, repeat, while, if, to`, command.line);
    }
    check(command.body || []);
    check(command.otherwise || []);
  });
  check(main);
  own.forEach(check);
  return { main, own };
};

/** How long a program is: one for every command. Comments and empty lines are free. */
export const lengthOf = ({ main, own }) => {
  const count = (commands) => commands.reduce((sum, c) => sum + 1 + count(c.body || []) + count(c.otherwise || []) + (c.otherwise?.length ? 1 : 0), 0);
  return count(main) + [...own.values()].reduce((sum, body) => sum + 1 + count(body), 0);
};

// ---- 3. Run ----

/**
 * Runs a program. This is a generator: at every `yield` it stops and waits until it is asked to
 * go on. So the page can show one action at a time, and an endless loop can't freeze it.
 *
 * @param sense (sensor) => true or false, asked while the program runs
 * Yields { line, action } for everything the robot does, and { line } for every check.
 */
export function* run({ main, own }, sense) {
  const holds = ({ sensor, not }) => sense(sensor) !== not;

  function* runBlock(commands, calls) {
    for (const command of commands) {
      const { type, line } = command;
      if (type === 'action') yield { line, action: command.action };
      else if (type === 'repeat') {
        for (let i = 0; i < command.times; i++) {
          yield { line };
          yield* runBlock(command.body, calls);
        }
      } else if (type === 'while') {
        while (true) {
          yield { line };
          if (!holds(command.condition)) break;
          yield* runBlock(command.body, calls);
        }
      } else if (type === 'if') {
        yield { line };
        yield* runBlock(holds(command.condition) ? command.body : command.otherwise, calls);
      } else {
        if (calls >= MOST_CALLS) throw new RobotError(`"${command.name}" keeps calling itself`, line);
        yield { line };
        yield* runBlock(own.get(command.name), calls + 1);
      }
    }
  }
  yield* runBlock(main, 0);
}
