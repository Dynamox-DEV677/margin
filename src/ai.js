// Talks to /api/ask. Every request carries the student's Firebase ID token.
import { idToken } from './firebase.js';

async function post(body, signal) {
  const token = await idToken();
  const r = await fetch('/api/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal,
  });
  if (!r.ok) {
    let msg = 'The tutor could not answer. Try again.';
    try { msg = (await r.json()).error || msg; } catch {}
    throw Object.assign(new Error(msg), { status: r.status });
  }
  return r;
}

// JSON tasks: analyze, explain, teach, solve, quiz, mark.
export async function askJson(task, data, signal) {
  const r = await post({ task, ...data }, signal);
  return r.json();
}

// Streaming chat: calls onText with the whole text so far, resolves with the final text.
export async function askStream(data, onText, signal) {
  const r = await post({ task: 'chat', ...data }, signal);
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    text += dec.decode(value, { stream: true });
    onText(text);
  }
  return text;
}

export const errText = e => e?.name === 'AbortError' ? '' : (e?.message && !/fetch|network/i.test(e.message) ? e.message : 'No connection. Check your internet and try again.');
