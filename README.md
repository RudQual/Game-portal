# Game Portal

Logic games you can play in 2D or 3D, plus a programming quiz scored on the server.

- **Connect Four** and **4×4×4 Tic-Tac-Toe** for two players on one screen. Switch between 2D and 3D in the middle of a game.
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
client/         React + Vite. Board2D and Board3D (Three.js) draw the same game state
server/         Express + MongoDB: accounts, quiz questions, quiz attempts
```

Both board games run on one set of rules, `shared/games/lineGame.js`, with different settings. The tests play 4,000 random games and compare its win check with a second one written in a different way.
