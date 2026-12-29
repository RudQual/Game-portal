// App.jsx
import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Login from './pages/login/Login';
import Signup from './pages/login/Signup';
import Home from './pages/home/Home';
import AdminQuiz from './pages/quiz/AdminQuiz';
import QuizPlay from './pages/quiz/QuizPlay';
import GamePage from './pages/games/GamePage';
import LivePage from './pages/live/LivePage';
import DailyPage from './pages/solo/DailyPage';
import RobotPage from './pages/robot/RobotPage';

function App() {
  const [loggedInUser, setLoggedInUser] = useState(null);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      setLoggedInUser(JSON.parse(storedUser));
    }
  }, []);

  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home user={loggedInUser} />} />
        <Route path="/login" element={<Login setLoggedInUser={setLoggedInUser} />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/admin/quiz" element={<AdminQuiz />} />
        <Route path="/quiz/play" element={<QuizPlay />} />
        <Route path="/daily" element={<DailyPage />} />
        <Route path="/robot" element={<RobotPage />} />
        <Route path="/live/:code" element={<LivePage />} />
        <Route path="/games/:id" element={<GamePage />} />
      </Routes>
    </Router>
  );
}

export default App;
