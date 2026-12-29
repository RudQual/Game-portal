// client/src/pages/live/useMatch.js: keeps an online match up to date.
import { useCallback, useEffect, useState } from 'react';
import api from '../../utils/api';

const SILENCE = 25_000; // the server says something every 10 seconds. After this, the line is dead.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Answers can arrive in the wrong order. A match only ever moves forward, so an older one is easy to tell.
const age = (match) => ['waiting', 'playing', 'over'].indexOf(match.status) * 1000 + match.moves.length + (match.next ? 0.5 : 0);
const newer = (old, match) => (old && old.code === match.code && age(match) < age(old) ? old
  : { ...match, endsAt: match.timeLeft === null ? null : Date.now() + match.timeLeft });

/**
 * Reads the live stream. The browser has EventSource for this, but it can't send the login token,
 * and a token in the address would end up in log files.
 */
async function readStream(code, signal, onMatch) {
  const quiet = new AbortController();
  let timer;
  const heard = () => { clearTimeout(timer); timer = setTimeout(() => quiet.abort(), SILENCE); };
  try {
    heard();
    const res = await fetch(`/api/matches/${code}/events`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      signal: AbortSignal.any([signal, quiet.signal])
    });
    if (!res.ok) return res; // the caller decides if it's worth trying again
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) return null;
      heard();
      const messages = (text + value).split('\n\n');
      text = messages.pop(); // the last one may not be complete yet
      for (const message of messages) if (message.startsWith('data: ')) onMatch(JSON.parse(message.slice(6)));
    }
  } finally {
    clearTimeout(timer);
  }
}

/** @returns match, connected, a problem to show, and act(path, body) for everything a player can do */
const useMatch = (code) => {
  const [match, setMatch] = useState(null);
  const [connected, setConnected] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    const leave = new AbortController();
    setMatch(null);
    setProblem('');
    (async () => {
      for (let pause = 1000; !leave.signal.aborted; pause = Math.min(pause * 2, 10_000)) {
        try {
          const refused = await readStream(code, leave.signal, (view) => {
            pause = 1000;
            setConnected(true);
            setMatch((old) => newer(old, view));
          });
          if (refused && refused.status < 500) {
            const { message } = await refused.json();
            return setProblem(message);
          }
        } catch {
          // No connection, or the silence was too long
        }
        if (leave.signal.aborted) return undefined;
        setConnected(false);
        await wait(pause);
      }
      return undefined;
    })();
    return () => leave.abort();
  }, [code]);

  /** Sends something to the server. Without an answer it asks again: the server counts it only once. */
  const act = useCallback(async (path, body) => {
    setProblem('');
    for (let attempt = 1; ; attempt++) {
      try {
        const { data } = await api.post(`/matches/${code}${path}`, body);
        if (data.code === code) setMatch((old) => newer(old, data));
        return data;
      } catch (err) {
        if (err.response && err.response.status < 500) {
          setProblem(err.response.data?.message || 'The server refused that.');
          return null;
        }
        if (attempt === 4) {
          setProblem('The server didn\'t answer. Please try again.');
          return null;
        }
        await wait(attempt * 700);
      }
    }
  }, [code]);

  return { match, connected, problem, act };
};

export default useMatch;
