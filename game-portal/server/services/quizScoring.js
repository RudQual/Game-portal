// server/services/quizScoring.js: the quiz's scoring rules.
// Pure functions: same input, same output, no database. That makes them easy to test.
const RULES = {
  CORRECT: 10,
  HINT_COST: 2,
  STREAK_BONUS: 5,
  STREAK_NEEDED: 2,      // the bonus starts with the 3rd correct answer in a row
  WRONG: -5,
  DAILY_LIMIT: 50,
  QUESTIONS: 20,
  TIME_LIMIT_MS: 20 * 60 * 1000,
};

/** Points and new streak for one answer. `streak` is the number of correct answers just before it. */
const scoreAnswer = ({ correct, usedHint, streak }) => {
  if (!correct) return { points: RULES.WRONG, streak: 0 };

  let points = RULES.CORRECT;
  if (usedHint) points -= RULES.HINT_COST;
  if (streak >= RULES.STREAK_NEEDED) points += RULES.STREAK_BONUS;
  return { points, streak: streak + 1 };
};

module.exports = { RULES, scoreAnswer };
