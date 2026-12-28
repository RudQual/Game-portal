// server/routes/quizRoutes.js
const express = require('express');
const router = express.Router();
const {
  getAllQuestions,
  addQuestion,
  updateQuestion,
  deleteQuestion,
} = require('../controllers/quizController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

// GET all questions with their answers (admin only; players use /api/quiz/attempts)
router.get('/', requireAuth, requireAdmin, getAllQuestions);

// POST new question (admin only)
router.post('/', requireAuth, requireAdmin, addQuestion);

// PUT update question (admin only)
router.put('/:id', requireAuth, requireAdmin, updateQuestion);

// DELETE question (admin only)
router.delete('/:id', requireAuth, requireAdmin, deleteQuestion);

module.exports = router;
