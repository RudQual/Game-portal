// server/config/env.js: reads settings from server/.env and refuses to start if they're unsafe.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const MIN_SECRET_LENGTH = 32;
const secret = process.env.JWT_SECRET || '';

if (secret.length < MIN_SECRET_LENGTH) {
  throw new Error(
    `JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters. Copy .env.example to .env and set it.`
  );
}

module.exports = {
  JWT_SECRET: secret,
  PORT: process.env.PORT || 5000,
  TRUST_PROXY: Number(process.env.TRUST_PROXY) || 0,
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/game-portal',
};
