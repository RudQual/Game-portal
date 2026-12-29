// server/routes/userRoutes.js
const express = require('express');
const router = express.Router();
const { registerUser, loginUser, getUserProfile } = require('../controllers/userController');
const { requireAuth } = require('../middleware/auth');
const { loginLimits, signupLimit } = require('../middleware/limits');

router.post('/register', signupLimit, registerUser);
router.post('/login', loginLimits, loginUser);
router.get('/profile', requireAuth, getUserProfile);

module.exports = router;
