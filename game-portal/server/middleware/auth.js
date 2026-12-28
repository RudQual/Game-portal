// server/middleware/auth.js: the two guards that stand in front of protected routes.
//
// A middleware is a function that runs BEFORE the route's own code.
// It has two choices:
//   1. let the request through:  next()
//   2. stop it with an answer:   return res.status(401).json({ message: '...' })
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');

/** Guard 1: "Who are you?" Lets the request through only with a valid login token. */
const requireAuth = (req, res, next) => {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Please log in' });
  }

  const token = header.split(' ')[1];

  try {
    req.user = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Your session is invalid or has expired. Please log in again.' });
  }

  // Outside the try, so an error in the route itself isn't reported as a bad token
  return next();
};

/** Guard 2: "Are you allowed?" Always runs after requireAuth, so req.user is already set. */
const requireAdmin = (req, res, next) => {
  if (req.user.isAdmin !== true) {
    return res.status(403).json({ message: 'Admins only' });
  }

  return next();
};

module.exports = { requireAuth, requireAdmin };
