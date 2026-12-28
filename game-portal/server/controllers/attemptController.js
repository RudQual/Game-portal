// server/controllers/attemptController.js: playing the quiz.
//
// The browser is told the question and the options, never the answer. It sends back the
// player's choice, and everything that affects the score is worked out here.
const mongoose = require('mongoose');
const QuizAttempt = require('../models/QuizAttempt');
const QuizQuestion = require('../models/QuizQuestion');
const { RULES, scoreAnswer } = require('../services/quizScoring');

const DUPLICATE_KEY = 11000;

/** What the player may see. Hidden fields are left out by never being added. */
const publicView = async (attempt) => {
  const view = {
    id: attempt._id,
    status: attempt.status,
    endReason: attempt.endReason,
    score: attempt.score,
    streak: attempt.streak,
    number: attempt.index + 1,
    total: attempt.questions.length,
    secondsLeft: Math.max(0, Math.ceil((attempt.expiresAt - Date.now()) / 1000))
  };
  if (attempt.status !== 'active') return view;

  const question = await QuizQuestion.findById(attempt.questions[attempt.index]);
  view.question = question
    ? { text: question.question, options: question.options, difficulty: question.difficulty, hasHint: !!question.hint }
    : null; // an admin deleted it while the quiz was running
  if (question && attempt.usedHint) view.hint = question.hint;
  return view;
};

const finish = (attempt, endReason) => QuizAttempt.findOneAndUpdate(
  { _id: attempt._id, status: 'active' },
  { status: 'finished', endReason, finishedAt: new Date() },
  { returnDocument: 'after' }
).then((updated) => updated || QuizAttempt.findById(attempt._id));

/** The player's own attempt, closed first if its time ran out. Null if it isn't theirs. */
const loadAttempt = async (req) => {
  if (!mongoose.isValidObjectId(req.params.id)) return null;
  const attempt = await QuizAttempt.findOne({ _id: req.params.id, user: req.user.id });
  if (attempt && attempt.status === 'active' && attempt.expiresAt <= Date.now()) return finish(attempt, 'time');
  return attempt;
};

const pointsToday = async (userId) => {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const attempts = await QuizAttempt.find({ user: userId, status: 'finished', finishedAt: { $gte: startOfDay } });
  return attempts.reduce((sum, a) => sum + a.score, 0);
};

const notFound = (res) => res.status(404).json({ message: 'Quiz attempt not found' });
const serverError = (res, err) => {
  console.error('Quiz attempt error:', err);
  return res.status(500).json({ message: 'Something went wrong with the quiz' });
};

// POST /api/quiz/attempts: start a quiz, or continue the one already running
const startAttempt = async (req, res) => {
  try {
    const active = await QuizAttempt.findOne({ user: req.user.id, status: 'active' });
    if (active) {
      if (active.expiresAt > Date.now()) return res.json(await publicView(active));
      await finish(active, 'time');
    }

    const earned = await pointsToday(req.user.id);
    if (earned >= RULES.DAILY_LIMIT) {
      return res.status(403).json({ message: `You've reached today's limit of ${RULES.DAILY_LIMIT} points. Come back tomorrow!` });
    }

    const picked = await QuizQuestion.aggregate([{ $sample: { size: RULES.QUESTIONS } }, { $project: { _id: 1 } }]);
    if (!picked.length) return res.status(404).json({ message: 'There are no quiz questions yet' });

    const attempt = await QuizAttempt.create({
      user: req.user.id,
      questions: picked.map((q) => q._id),
      target: RULES.DAILY_LIMIT - earned,
      expiresAt: new Date(Date.now() + RULES.TIME_LIMIT_MS)
    });
    return res.status(201).json(await publicView(attempt));
  } catch (err) {
    if (err.code === DUPLICATE_KEY) {
      const active = await QuizAttempt.findOne({ user: req.user.id, status: 'active' });
      if (active) return res.json(await publicView(active));
    }
    return serverError(res, err);
  }
};

// POST /api/quiz/attempts/:id/hint
const useHint = async (req, res) => {
  try {
    const attempt = await loadAttempt(req);
    if (!attempt) return notFound(res);
    if (attempt.status !== 'active') return res.status(409).json({ message: 'This quiz has ended', attempt: await publicView(attempt) });

    const question = await QuizQuestion.findById(attempt.questions[attempt.index]);
    if (!question?.hint) return res.status(404).json({ message: 'This question has no hint' });

    const updated = await QuizAttempt.findOneAndUpdate(
      { _id: attempt._id, status: 'active', index: attempt.index },
      { usedHint: true },
      { returnDocument: 'after' }
    );
    if (!updated) return res.status(409).json({ message: 'You already moved on from this question' });
    return res.json(await publicView(updated));
  } catch (err) {
    return serverError(res, err);
  }
};

// POST /api/quiz/attempts/:id/answer  { number, option }
const submitAnswer = async (req, res) => {
  try {
    const attempt = await loadAttempt(req);
    if (!attempt) return notFound(res);
    if (attempt.status !== 'active') return res.status(409).json({ message: 'This quiz has ended', attempt: await publicView(attempt) });

    const { number, option } = req.body || {};
    if (number !== attempt.index + 1) {
      return res.status(409).json({ message: 'You already answered this question', attempt: await publicView(attempt) });
    }

    const question = await QuizQuestion.findById(attempt.questions[attempt.index]);
    if (question && !question.options.includes(option)) {
      return res.status(400).json({ message: 'Choose one of the options' });
    }

    // A question deleted mid-quiz is skipped: no points, streak kept
    const correct = question ? option === question.correctAnswer : null;
    const result = question
      ? scoreAnswer({ correct, usedHint: attempt.usedHint, streak: attempt.streak })
      : { points: 0, streak: attempt.streak };

    const score = Math.min(attempt.score + result.points, attempt.target);
    const change = { score, streak: result.streak, usedHint: false, index: attempt.index + 1 };

    const endReason = score >= attempt.target ? 'limit'
      : change.index >= attempt.questions.length ? 'completed'
        : null;
    if (endReason) Object.assign(change, { status: 'finished', endReason, finishedAt: new Date() });

    // The filter repeats what we just read. If another request changed it in the meantime,
    // nothing matches, so one question can never be scored twice.
    const updated = await QuizAttempt.findOneAndUpdate(
      { _id: attempt._id, status: 'active', index: attempt.index, usedHint: attempt.usedHint },
      change,
      { returnDocument: 'after' }
    );
    if (!updated) return res.status(409).json({ message: 'You already answered this question' });

    return res.json({ correct, points: score - attempt.score, attempt: await publicView(updated) });
  } catch (err) {
    return serverError(res, err);
  }
};

// POST /api/quiz/attempts/:id/end
const endAttempt = async (req, res) => {
  try {
    const attempt = await loadAttempt(req);
    if (!attempt) return notFound(res);
    const ended = attempt.status === 'active' ? await finish(attempt, 'quit') : attempt;
    return res.json(await publicView(ended));
  } catch (err) {
    return serverError(res, err);
  }
};

module.exports = { startAttempt, useHint, submitAnswer, endAttempt };
