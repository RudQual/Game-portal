// server/scripts/dev-local.js: runs the API with a temporary database, so MongoDB doesn't
// need to be installed. Everything in it is deleted when you stop it with Ctrl+C.
//
// The two accounts below exist only in that temporary database.
const path = require('path');

// The database program is saved under server/node_modules. Working from server/ finds that copy;
// from any other folder it would be downloaded again (about 900 MB).
process.chdir(path.join(__dirname, '..'));

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');

const ACCOUNTS = [
  { username: 'Demo Player', email: 'player@demo.local', password: 'demo-player', isAdmin: false },
  { username: 'Demo Admin', email: 'admin@demo.local', password: 'demo-admin', isAdmin: true }
];

// [question, options (the first one is correct), hint, difficulty]
const QUESTIONS = [
  ['Which HTTP status means "you are not logged in"?', ['401', '403', '404', '500'], 'It is one lower than 402.', 'easy'],
  ['Which HTTP status means "you are logged in, but not allowed"?', ['403', '401', '400', '409'], 'Forbidden.', 'easy'],
  ["What does 'a b'.split(' ') return?", ["['a', 'b']", "'ab'", "['a b']", '2'], 'It returns a list.', 'easy'],
  ['Which data structure is first in, first out?', ['Queue', 'Stack', 'Tree', 'Hash map'], 'Think of a line at a shop.', 'easy'],
  ['How many steps does binary search need for 1,000 sorted items, at most?', ['10', '100', '500', '1,000'], '2 to the power of 10 is 1,024.', 'medium'],
  ['Why are passwords stored as hashes?', ['A leaked database does not reveal them', 'They take less space', 'They are faster to compare', 'So they can be decrypted later'], 'Hashing only goes one way.', 'medium'],
  ['What is a pure function?', ['Same input, same output, no side effects', 'A function with no arguments', 'A function that returns nothing', 'A function written in one line'], 'Think of maths.', 'medium'],
  ['What does an atomic database update guarantee?', ['It happens completely or not at all', 'It is always fast', 'It cannot fail', 'It is encrypted'], 'Atom: cannot be split.', 'hard'],
  ['What is the average time to look up a key in a hash map?', ['O(1)', 'O(n)', 'O(log n)', 'O(n log n)'], 'It does not grow with the size.', 'medium'],
  ['How many directions can a line run in on a 3D grid, counting opposites once?', ['13', '6', '9', '26'], 'Half of 26.', 'hard']
];

async function main() {
  const mongo = await MongoMemoryServer.create();

  // Set before anything loads config/env.js. Real environment values win over the .env file.
  process.env.MONGO_URI = mongo.getUri('game-portal');
  if ((process.env.JWT_SECRET || '').length < 32) process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

  const User = require('../models/User');
  const QuizQuestion = require('../models/QuizQuestion');
  require('../server'); // connects and starts listening

  await User.insertMany(await Promise.all(ACCOUNTS.map(async (a) => ({ ...a, password: await bcrypt.hash(a.password, 10) }))));
  await QuizQuestion.insertMany(QUESTIONS.map(([question, options, hint, difficulty]) => ({
    question, correctAnswer: options[0], hint, difficulty,
    options: [...options].sort() // so the correct one isn't always first
  })));

  console.log('Temporary database ready. Demo accounts:');
  for (const a of ACCOUNTS) console.log(`  ${a.email} / ${a.password}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
