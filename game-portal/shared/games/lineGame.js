// shared/games/lineGame.js: rules for "get N in a row" games on a grid of any size, flat or 3D.
//
// Connect Four and 4x4x4 Tic-Tac-Toe are the same game with different settings, so the rules
// are written once. Nothing here draws anything: the 2D view, the 3D view, and later the bots
// and the server all use these same functions.
//
// A state is plain data and is never changed. applyMove returns a NEW state, which makes
// undo, bots and replays simple.

/**
 * Directions a line can run in: every step of -1, 0 or 1 along x, y and z.
 * Opposite steps are the same line, so only the first of each pair is kept: 13 of 26.
 */
const DIRECTIONS = [];
for (const dx of [-1, 0, 1]) {
  for (const dy of [-1, 0, 1]) {
    for (const dz of [-1, 0, 1]) {
      const firstNonZero = dx || dy || dz;
      if (firstNonZero > 0) DIRECTIONS.push([dx, dy, dz]);
    }
  }
}

/**
 * @param size    [width, height, depth]; a flat board has depth 1
 * @param need    how many in a row wins
 * @param gravity true: a move is a column and the piece falls. false: a move is a cell.
 */
export function createLineGame({ id, name, description, size, need, gravity, players }) {
  const [width, height, depth] = size;
  const cellCount = width * height * depth;

  // The board is one flat list. These two convert between a position and a place in the list.
  const indexOf = (x, y, z) => x + y * width + z * width * height;
  const positionOf = (index) => [
    index % width,
    Math.floor(index / width) % height,
    Math.floor(index / (width * height))
  ];
  const inside = (x, y, z) => x >= 0 && x < width && y >= 0 && y < height && z >= 0 && z < depth;

  const newGame = () => ({
    board: Array(cellCount).fill(null), // null = empty, otherwise 0 or 1 (the player)
    turn: 0,
    moves: 0,
    winner: null,
    line: null,    // the winning cells, for highlighting
    lastCell: null
  });

  const isOver = (state) => state.winner !== null || state.moves === cellCount;

  /** The cell a move fills, or -1 if the move isn't possible. */
  const landingCell = (state, move) => {
    if (!Number.isInteger(move) || move < 0) return -1;
    if (!gravity) return move < cellCount && state.board[move] === null ? move : -1;
    if (move >= width * depth) return -1;

    const x = move % width;
    const z = Math.floor(move / width);
    for (let y = 0; y < height; y++) { // y = 0 is the bottom row
      const index = indexOf(x, y, z);
      if (state.board[index] === null) return index;
    }
    return -1; // the column is full
  };

  const legalMoves = (state) => {
    if (isOver(state)) return [];
    const count = gravity ? width * depth : cellCount;
    return Array.from({ length: count }, (_, move) => move).filter((move) => landingCell(state, move) !== -1);
  };

  /** The winning line through `index`, or null. Only lines through the newest piece can be new. */
  const findLine = (board, index) => {
    const player = board[index];
    const [x, y, z] = positionOf(index);

    for (const [dx, dy, dz] of DIRECTIONS) {
      const line = [index];
      for (const sign of [1, -1]) { // walk forwards, then backwards
        let step = 1;
        while (true) {
          const [nx, ny, nz] = [x + dx * step * sign, y + dy * step * sign, z + dz * step * sign];
          if (!inside(nx, ny, nz) || board[indexOf(nx, ny, nz)] !== player) break;
          line.push(indexOf(nx, ny, nz));
          step++;
        }
      }
      if (line.length >= need) return line;
    }
    return null;
  };

  const applyMove = (state, move) => {
    if (isOver(state)) throw new Error('The game is over');
    const index = landingCell(state, move);
    if (index === -1) throw new Error(`Illegal move: ${move}`);

    const board = [...state.board]; // copy, so the old state stays as it was
    board[index] = state.turn;
    const line = findLine(board, index);

    return {
      board,
      turn: 1 - state.turn,
      moves: state.moves + 1,
      winner: line ? state.turn : null,
      line,
      lastCell: index
    };
  };

  const result = (state) => {
    if (state.winner !== null) return { over: true, winner: state.winner };
    return { over: isOver(state), winner: null }; // over with no winner = draw
  };

  /** The move a player means by picking the cell at x, y, z. */
  const moveAt = (x, y, z) => (gravity ? x + z * width : indexOf(x, y, z));

  return {
    id, name, description, size, need, gravity, players,
    newGame, legalMoves, applyMove, result,
    indexOf, positionOf, moveAt, landingCell
  };
}
