// server/app.js: builds the Express app. Kept apart from server.js so tests can use it
// without opening a port or connecting to a database.
const express = require('express');
const cors = require('cors');
const userRoutes = require('./routes/userRoutes');
const quizRoutes = require('./routes/quizRoutes');
const attemptRoutes = require('./routes/attemptRoutes');
const runRoutes = require('./routes/runRoutes');

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/users', userRoutes);             // login, signup, profile
app.use('/api/quiz/attempts', attemptRoutes);  // playing the quiz
app.use('/api/runs', runRoutes);               // solo games and their leaderboards
app.use('/api/quiz', quizRoutes);              // managing questions (admin)

app.get('/', (req, res) => {
  res.send('Game Portal Backend is running');
});

module.exports = app;
