// shared/bots/position.js: a board that is fast to try moves on.
//
// The rules (lineGame.js) copy the board for every move, which is simple and safe. A bot tries
// a hundred thousand moves before it plays one, so here one board is changed and changed back.
//
// The trick is what it remembers: for every possible line, how many pieces each player has in it.
// A move only touches the few lines through its cell, so the winner and the score are always known
// without looking at the whole board.

const known = new Map(); // game -> its lines, worked out once

/** Every possible winning line, and for every cell the numbers of the lines through it. */
export const linesOf = (game) => {
  if (known.has(game)) return known.get(game);
  const [width, height, depth] = game.size;
  const lines = [];
  const through = Array.from({ length: width * height * depth }, () => []);

  for (let start = 0; start < through.length; start++) {
    const [x, y, z] = game.positionOf(start);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      if ((dx || dy || dz) <= 0) continue; // each line once, not from both ends
      const [ex, ey, ez] = [x + dx * (game.need - 1), y + dy * (game.need - 1), z + dz * (game.need - 1)];
      if (ex < 0 || ex >= width || ey < 0 || ey >= height || ez < 0 || ez >= depth) continue;
      const line = Array.from({ length: game.need }, (_, i) => game.indexOf(x + dx * i, y + dy * i, z + dz * i));
      line.forEach((cell) => through[cell].push(lines.length));
      lines.push(line);
    }
  }

  // Moves with more lines through them are usually better. Trying good moves first saves work.
  const moveCount = game.gravity ? width * depth : through.length;
  const value = (move) => (game.gravity
    ? through.filter((_, cell) => { const [x, y, z] = game.positionOf(cell); return game.moveAt(x, y, z) === move; }).flat().length
    : through[move].length);
  const values = Array.from({ length: moveCount }, (_, move) => value(move));
  const order = values.map((_, move) => move).sort((a, b) => values[b] - values[a] || a - b);

  const result = { lines, through, order };
  known.set(game, result);
  return result;
};

export class Position {
  constructor(game, state) {
    const { lines, through, order } = linesOf(game);
    this.game = game;
    this.through = through;
    this.order = order;
    this.board = Array(through.length).fill(null);
    this.counts = [new Uint8Array(lines.length), new Uint8Array(lines.length)];
    this.score = 0;       // above 0: good for player 0
    this.winner = null;
    this.played = [];     // cells, so that moves can be taken back
    state.board.forEach((player, cell) => { if (player !== null) this.put(cell, player); });
    this.pieces = this.played.length;
    this.played = [];
    this.turn = state.turn;
  }

  /** A line only counts for a player as long as the other one isn't in it. More pieces count much more. */
  lineValue(line) {
    const [a, b] = [this.counts[0][line], this.counts[1][line]];
    if (a && b) return 0;
    return a ? 6 ** (a - 1) : b ? -(6 ** (b - 1)) : 0;
  }

  put(cell, player) {
    this.board[cell] = player;
    this.played.push(cell);
    for (const line of this.through[cell]) {
      this.score -= this.lineValue(line);
      this.counts[player][line]++;
      this.score += this.lineValue(line);
      if (this.counts[player][line] === this.game.need) this.winner = player;
    }
  }

  get full() { return this.pieces + this.played.length === this.board.length; }
  get over() { return this.winner !== null || this.full; }

  moves() {
    return this.over ? [] : this.order.filter((move) => this.game.landingCell(this, move) !== -1);
  }

  play(move) {
    this.put(this.game.landingCell(this, move), this.turn);
    this.turn = 1 - this.turn;
  }

  undo() {
    const cell = this.played.pop();
    const player = this.board[cell];
    this.board[cell] = null;
    for (const line of this.through[cell]) {
      this.score -= this.lineValue(line);
      this.counts[player][line]--;
      this.score += this.lineValue(line);
    }
    this.turn = player;
    this.winner = null; // nobody can move after a win, so before this move there was none
  }
}
