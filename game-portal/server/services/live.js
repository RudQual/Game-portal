// server/services/live.js: who is watching which match on this server.
//
// It only says "look again". What happened is always read from the database, so a message that gets
// lost, or a change made by another server, is found at the next look.
const watchers = new Map(); // code -> functions to call

const watch = (code, callback) => {
  if (!watchers.has(code)) watchers.set(code, new Set());
  watchers.get(code).add(callback);
  return () => {
    const callbacks = watchers.get(code);
    callbacks?.delete(callback);
    if (callbacks?.size === 0) watchers.delete(code);
  };
};

const notify = (code) => {
  for (const callback of watchers.get(code) || []) callback();
};

module.exports = { watch, notify, watchers };
