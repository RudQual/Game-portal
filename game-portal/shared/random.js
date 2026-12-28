// shared/random.js: random numbers that can be repeated.
//
// Math.random() gives something else every time. Here the same seed always gives the same
// numbers, so a game can be played again exactly: for a test, for a replay, and for the server
// that checks a score.

/** A function that returns the next random number from 0 up to (not including) 1. */
export const randomFrom = (seed) => {
  let state = seed >>> 0;
  return () => {
    // "mulberry32": a well-known way to stir 32 bits until they look random
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
};

/**
 * The same, for games: they are never changed, so the state has to carry the seed along.
 * Returns [a whole number from 0 to below `max`, the seed for next time].
 */
export const pick = (seed, max) => [Math.floor(randomFrom(seed)() * max), (seed + 0x6d2b79f5) >>> 0];

/** A copy of the list in random order (Fisher-Yates: every order is equally likely). */
export const shuffle = (list, random) => {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};
