import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../utils/api';
import './QuizPlay.css';

const END_MESSAGES = {
  limit: "🎉 You've reached today's points limit!",
  completed: '🏁 You answered every question!',
  time: "⏱️ Time's up!",
  quit: 'Quiz ended.'
};

const formatTime = (seconds) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

// The server keeps the score, the timer and the answers. This page only shows what the
// server says and sends back the player's choices.
const QuizPlay = () => {
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const show = useCallback((next) => {
    setAttempt(next);
    setTimeLeft(next.secondsLeft);
  }, []);

  /** Runs one request at a time and shows whatever the server answers. */
  const send = useCallback(async (request, onSuccess) => {
    setBusy(true);
    try {
      const { data } = await request();
      onSuccess(data);
    } catch (err) {
      const data = err.response?.data;
      if (data?.attempt) show(data.attempt);
      else setProblem(data?.message || "Can't reach the server. Check that it's running, then try again.");
    } finally {
      setBusy(false);
    }
  }, [show]);

  useEffect(() => {
    send(() => api.post('/quiz/attempts'), show);
  }, [send, show]);

  const active = attempt?.status === 'active';

  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setTimeLeft((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => clearInterval(timer);
  }, [active]);

  const end = useCallback(() => {
    if (attempt) send(() => api.post(`/quiz/attempts/${attempt.id}/end`), show);
  }, [attempt, send, show]);

  useEffect(() => {
    if (active && timeLeft === 0 && !busy) end();
  }, [active, timeLeft, busy, end]);

  const answer = (option) => send(
    () => api.post(`/quiz/attempts/${attempt.id}/answer`, { number: attempt.number, option }),
    (data) => {
      const points = data.points > 0 ? `+${data.points}` : data.points;
      setMessage(data.correct === null ? 'That question was removed, so it was skipped.'
        : data.correct ? `✅ Correct! ${points} points` : `❌ Wrong answer. ${points} points`);
      show(data.attempt);
    }
  );

  const hint = () => send(() => api.post(`/quiz/attempts/${attempt.id}/hint`), show);

  if (problem) {
    return (
      <div className="quiz-container quiz-end">
        <p role="alert">{problem}</p>
        <button onClick={() => navigate('/')} className="home-btn">Back to Home</button>
      </div>
    );
  }
  if (!attempt) return <div className="quiz-container"><p>Loading questions...</p></div>;

  return (
    <div className="quiz-container">
      <div className="quiz-header">
        <h2>🧠 Code Quiz Show</h2>
        <div className="quiz-meta">
          <span>Score: {attempt.score}</span>
          <span>Streak: {attempt.streak}</span>
          {active && <span>⏰ {formatTime(timeLeft)}</span>}
        </div>
      </div>

      {active ? (
        <div className="quiz-box">
          <h3>Q{attempt.number} of {attempt.total}: {attempt.question?.text ?? 'This question was removed.'}</h3>
          <div className="options">
            {attempt.question ? attempt.question.options.map((option) => (
              <button key={option} className="option-btn" disabled={busy} onClick={() => answer(option)}>
                {option}
              </button>
            )) : (
              <button className="option-btn" disabled={busy} onClick={() => answer(null)}>Skip</button>
            )}
          </div>
          {attempt.hint && <p className="quiz-message">💡 Hint: {attempt.hint}</p>}
          <div className="quiz-actions">
            <button onClick={hint} className="hint-btn" disabled={busy || !attempt.question?.hasHint || !!attempt.hint}>
              Show hint (-2 points)
            </button>
            <button onClick={end} className="end-btn" disabled={busy}>End Quiz</button>
          </div>
          <p className="quiz-message" role="status">{message}</p>
        </div>
      ) : (
        <div className="quiz-end">
          <h3>{END_MESSAGES[attempt.endReason]}</h3>
          <p>Your final score: {attempt.score}</p>
          <button onClick={() => navigate('/')} className="home-btn">Back to Home</button>
        </div>
      )}
    </div>
  );
};

export default QuizPlay;
