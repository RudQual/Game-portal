// server/app.js: builds the Express app. Kept apart from server.js so tests can use it
// without opening a port or connecting to a database.
const express = require('express');
const cors = require('cors');
const userRoutes = require('./routes/userRoutes');
const quizRoutes = require('./routes/quizRoutes');

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/users', userRoutes);   // login, signup, profile
app.use('/api/quiz', quizRoutes);    // quiz questions

app.get('/', (req, res) => {
  res.send('Game Portal Backend is running');
});

module.exports = app;
