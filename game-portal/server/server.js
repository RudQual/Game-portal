// server/server.js: connects to the database and starts listening.
const { PORT, MONGO_URI } = require('./config/env');
const mongoose = require('mongoose');
const app = require('./app');

mongoose.connect(MONGO_URI)
  .then(() => console.log('✅ Connected to MongoDB'))
  .catch((err) => console.error('❌ MongoDB connection error:', err));

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
