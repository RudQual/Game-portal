# Game Portal

Logic games you can play in 2D or 3D, with bots, a leaderboard that checks every score, and a robot you program yourself.

![2048 in 3D: tiles with a higher value are taller](docs/2048-3d.jpg)

- **Connect Four** and **4×4×4 Tic-Tac-Toe**, against a friend on the same screen, somebody **online**, or one of four bots. Afterwards, a **review** shows the moves that decided the game.
- **2048**, **Snake**, **Cube Snake** (six directions), **Minesweeper** a **Maze** that shows how A* finds the way out, and **Lights Out** with a solver.
- **Game of the day**: everybody gets the same game, one try, and a new one every day.
- **Robot Coder**: write small programs that steer a robot through nine levels.
- Every game has a 2D and a 3D view. Switch in the middle of a game.
- **Code Quiz** with a timer, hints, a streak bonus and a daily points limit. The answers never reach the browser.

## Run it

You need Node.js 20.19 or newer. Open two terminals in `game-portal/`.

```bash
cd server
npm install           # also downloads a local MongoDB, about 900 MB the first time
npm run dev:local     # API on port 5000, with a temporary database and demo accounts
```

```bash
cd client
npm install
npm run dev           # http://localhost:3000
```

To use a real MongoDB instead, copy `server/.env.example` to `server/.env`, fill it in, and run `npm start` in `server/`.

## Tests

```bash
npm test              # run it in server/ and in shared/
```

## How it's built

```
shared/games/   the rules, as pure functions with no drawing code
shared/bots/    minimax with alpha-beta, and Monte Carlo tree search
shared/robot/   Robot Coder: the language, the board and the levels
client/         React + Vite. A 2D and a 3D view (Three.js) draw the same game state
server/         Express + MongoDB: accounts, quiz, leaderboards, game of the day, online matches
```

### A leaderboard without made-up scores

The browser never sends a score. The server picks the seed, which decides everything random in the game. At the end the browser sends its moves, for example `LLURD`. The server plays them again with the same rules and works out the score itself. It also refuses games that were played faster than possible.

The game of the day works the same way. Its seed is worked out from the date and a secret, so nobody can practise tomorrow's game today, and a unique index in the database makes sure that each player has one try.

It can't tell a person from a program that plays well. Minesweeper has no leaderboard, because the seed gives the mines away.

### Online: the server is the referee

Invite a friend with a link, or take the next person who is looking for an opponent. Anybody else with the link can watch.

- **A browser only asks for a move.** The server rebuilds the board from the stored moves with the shared rules, checks whose turn it is, and decides who won.
- **No move counts twice.** Each request says how many moves the player has seen, and the database update only works if that is still true. So two tabs can't both move, and a browser that got no answer simply sends the same move again.
- **Live updates** come over server-sent events, one open HTTP answer per player. The first message is always the whole match, so after a lost connection there is nothing to catch up on. The page reads it with `fetch`, because `EventSource` can't send the login token.
- **Finding an opponent** is one atomic update of one document per game: either you take the player who is waiting, or you wait there yourself. The tests let ten players arrive at once and expect five matches.
- **90 seconds per move.** Whoever lets them run out loses, also if they closed the browser.

A move reaches everybody on the same server at once. With several servers, players on another one see it within 10 seconds, when their stream looks at the database again.

### Which move lost the game?

The review looks at every position twice with the minimax bot: before a move and after it. It only reports what it can prove within 8 moves:

- a sure win was there, and the move didn't lead to one
- the move gave the other player a sure win, and another move wouldn't have

![The review shows the board before the mistake, with the better move marked](docs/review.jpg)

### Lights Out is a system of equations

Pressing a lamp twice does nothing, and the order doesn't matter. So each of the 25 lamps is pressed or not, and each lamp gives one equation in which 1 + 1 = 0. Gaussian elimination solves them. Two unknowns stay free, so there are four solutions, and the hint shows the shortest. The tests compare it with a search through every list of up to four lamps.

### Which bot is better?

`npm run tournament` in `shared/` lets them play each other. Connect Four, 200 games per pair with sides swapped, and 4 random moves at the start so that the games differ:

| | Won | Lost | Draw |
|---|---|---|---|
| MCTS (1,000 games) against MCTS (100 games) | 172 | 25 | 3 |
| MCTS (100 games) against minimax (2 moves ahead) | 27 | 168 | 5 |
| MCTS (1,000 games) against minimax (2 moves ahead) | 104 | 88 | 8 |
| MCTS (1,000 games) against minimax (4 moves ahead) | 91 | 103 | 6 |

More thinking helps MCTS a lot. The last two results are too close to say who is better. Minimax needs far less time for a move here: 0.2 ms, against 7 ms.

### Robot Coder

![A program of five commands that gets out of any of the three mazes](docs/robot-coder.jpg)

The text becomes lines, the lines become a tree, and an interpreter walks through the tree. It's a generator that stops after every step, so the page can show each one, and an endless loop can't freeze it. Levels with several maps need one program that solves all of them.

### The board games

Both board games run on one set of rules, `shared/games/lineGame.js`, with different settings. The tests play 4,000 random games and compare its win check with a second one written in a different way.
