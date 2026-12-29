// server/middleware/limits.js: slows down programs that guess passwords or create accounts.
//
// Hashing makes one guess slow, but without a limit somebody could still make thousands an hour.
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const MINUTE = 60 * 1000;
const address = (req) => ipKeyGenerator(req.ip); // treats a whole IPv6 network as one address

const limit = ({ windowMs, max, key = address, message, ...rest }) => rateLimit({
  windowMs,
  limit: max,
  keyGenerator: key,
  message: { message },
  standardHeaders: true, // tells the browser how long to wait
  legacyHeaders: false,
  ...rest
});

const slowDown = 'Too many failed logins. Please try again in 15 minutes.';

// Two limits, because each one alone has a hole:
//   per account and address: stops guessing one password. Not per account alone, or anybody could
//                            lock somebody else out by failing on purpose.
//   per address:             stops trying one common password on many accounts. Higher, because a
//                            whole school can share one address.
const loginLimits = [
  limit({
    windowMs: 15 * MINUTE, max: 10, skipSuccessfulRequests: true, message: slowDown,
    key: (req) => `${address(req)}|${String(req.body?.email).trim().toLowerCase().slice(0, 200)}`
  }),
  limit({ windowMs: 15 * MINUTE, max: 60, skipSuccessfulRequests: true, message: slowDown })
];

const signupLimit = limit({ windowMs: 60 * MINUTE, max: 20, message: 'Too many new accounts from here. Please try again in an hour.' });

// Runs after the login check, so it can count players instead of addresses
const matchLimit = limit({ windowMs: 10 * MINUTE, max: 60, key: (req) => String(req.user.id), message: 'Too many new games. Please wait a few minutes.' });

module.exports = { loginLimits, signupLimit, matchLimit };
