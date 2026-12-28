// shared/robot/levels.js: the levels of Robot Coder. `par` is how long my own solution is.
// A shorter one may exist.
//
// Levels with several maps are the interesting ones: a program that only knows one map by heart
// fails on the next. That's the difference between a list of steps and an algorithm.
export const levels = [
  {
    id: 'first-steps', name: 'First steps', par: 3,
    text: 'Take the star and go to the exit. Write one command per line: move, take.',
    maps: [['#####', '#>*E#', '#####']],
    start: 'move\n'
  },
  {
    id: 'corner', name: 'Around the corner', par: 6,
    text: 'The robot turns on the spot with "turn left" and "turn right".',
    maps: [['######', '#>.*##', '###.##', '###E##', '######']],
    start: 'move\nmove\ntake\n'
  },
  {
    id: 'long-way', name: 'A long way', par: 2,
    text: 'Nobody wants to write "move" ten times. Try: repeat 3: and put "move" below it, moved to the right.',
    maps: [['#############', '#>.........E#', '#############']],
    start: 'repeat 3:\n    move\n'
  },
  {
    id: 'stairs', name: 'Stairs', par: 7,
    text: 'What repeats here is more than one command.',
    maps: [['#######', '#>*####', '##.*###', '###.*##', '####.E#', '#######']],
    start: 'repeat 3:\n    move\n    take\n'
  },
  {
    id: 'unknown', name: 'How far?', par: 2,
    text: 'One program, two different maps. "while not exit:" goes on until the robot is there.',
    maps: [['########', '#>....E#', '########'], ['########', '#>.E...#', '########']],
    start: 'while not exit:\n'
  },
  {
    id: 'harvest', name: 'Harvest', par: 4,
    text: 'The stars are somewhere else in every map. "if star:" only does something when there is one.',
    maps: [['#########', '#>*.**.E#', '#########'], ['#########', '#>.*..*E#', '#########']],
    start: 'while not exit:\n    move\n'
  },
  {
    id: 'own-command', name: 'Your own command', par: 9,
    text: 'Make a command with "to side:" and use it with "side", as often as you like.',
    maps: [['#######', '#>...*#', '#.###.#', '#.###.#', '#.###.#', '#E...*#', '#######']],
    start: 'to side:\n    repeat 4:\n        move\n\nside\n'
  },
  {
    id: 'snake-path', name: 'Winding path', par: 7,
    text: 'The path turns, and every map turns differently. When there is a wall ahead, look to the right first.',
    maps: [
      ['#######', '#>..###', '###.###', '###..##', '####.##', '####E##', '#######'],
      ['#######', '#>.####', '##.####', '##....#', '#####.#', '#####E#', '#######']
    ],
    start: 'while not exit:\n    if wall:\n        turn right\n'
  },
  {
    id: 'maze', name: 'Any maze', par: 5,
    text: 'Three mazes, one program. Keep one hand on the wall and you always get out.',
    maps: [
      ['#########', '#>..#...#', '###.#.#.#', '#...#.#.#', '#.###.#.#', '#.....#E#', '#########'],
      ['#########', '#v#.....#', '#.#.###.#', '#.#.#E#.#', '#.#.#.#.#', '#...#...#', '#########'],
      ['#########', '#>......#', '#.#####.#', '#.#...#.#', '#.#.#.#.#', '#...#E..#', '#########']
    ],
    start: 'while not exit:\n    move\n'
  }
];
