// Margin's only server code: one Vercel function that relays tutor requests to Groq.
// - The Groq key lives only here (env GROQ_API_KEY), never in the browser.
// - Every request must carry a Firebase ID token; it is checked against Google's public keys.
// - The prompts live here too. The browser sends a task name plus the book text, not a prompt.
import { createRemoteJWKSet, jwtVerify } from 'jose';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'margin-941d7';
const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
const MODELS = (process.env.GROQ_MODELS || 'openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b,llama-3.3-70b-versatile').split(',').map(s => s.trim()).filter(Boolean);
const LIMIT_PER_MIN = 20;
const hits = new Map(); // uid -> [timestamps]; per instance, which is enough to stop one user draining the key

export const config = { maxDuration: 60 };

const RULES = `How to answer:
- The student is in Class 9 in India. Use plain words a 14-year-old understands.
- Answer questions about this book, about other chapters of the same subject, and about other Class 9 school subjects. If a request has nothing to do with school study, say in one short sentence that you only help with studying, and suggest one question about the page.
- Never mention line ids such as s7 or m12 in what the student reads.
- Plain text only. No Markdown, no headings, no bullet symbols, no LaTeX. Write maths with normal characters, such as 2x + 3y = 12, ×, ÷, −.`;

function bookBlock(b) {
  return `${clip(b.text, 14000)}\n\nThe student has page ${Number(b.page) + 1} open.`;
}

// Each task: build the messages and say whether the answer is JSON.
const TASKS = {
  chat(b) {
    const sys = `You are the tutor inside a study app called Margin. The student is reading the book below. Every line of the book starts with its id in square brackets.\n\n${bookBlock(b)}\n\n${RULES}
- 90 words at most, unless the student asks for a sum to be solved.
- For a sum, show short numbered steps and finish with the answer.
- If one or two lines of the book back up your answer, finish with one last line in exactly this form: SHOW: ${b.prefix || 's'}12, ${b.prefix || 's'}13
  Use only ids that appear in the book above. Leave that line out if nothing fits.`;
    const history = (Array.isArray(b.history) ? b.history : []).slice(-6)
      .filter(t => t && (t.role === 'user' || t.role === 'assistant'))
      .map(t => ({ role: t.role, content: clip(t.content, 1500) }));
    const q = b.line ? `About this line [${b.line.id}]: "${clip(b.line.t, 600)}"\n\n${clip(b.question, 600)}` : clip(b.question, 600);
    return { messages: [{ role: 'system', content: sys }, ...history, { role: 'user', content: q }], max: 700 };
  },

  explain(b) {
    const lines = (Array.isArray(b.lines) ? b.lines : []).slice(0, 6).map(l => `[${l.id}] ${clip(l.t, 600)}`).join('\n');
    const sys = `You are the tutor inside a study app called Margin. The student is reading the book below and tapped some lines to have them explained.\n\n${bookBlock(b)}\n\n${RULES}`;
    const user = `Explain these line(s) from the book:\n${lines}\n\nReturn JSON: {"notes":[{"id":"<line id>","x":"<1 to 3 sentences: say it another way, give the reason, or name the common mistake. Do not just repeat the line.>","eg":"<one everyday example, Indian context where natural>"}]}. One note per line, same ids.`;
    return { messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], json: true, max: 900 };
  },

  analyze(b) {
    const sys = `You are the analyzer inside a study app called Margin. You read one page of a Class 9 textbook and tell the student what matters on it.\n\n${bookBlock(b)}\n\n${RULES}`;
    const user = `Analyse page ${Number(b.page) + 1} only. Return JSON:
{"summary":"<one sentence on what this page teaches, max 160 characters>",
 "ideas":[{"t":"<key idea, max 70 characters>","line":"<id of the line on this page that says it>"}],
 "terms":[{"term":"<a word to know>","def":"<max 160 characters>","line":"<id of the line that introduces it>"}],
 "predict":[{"q":"<a likely exam question on this page>","marks":2,"model":"<model answer, 2 to 4 sentences>","line":"<id of the line that answers it>"}]}
Exactly 3 ideas, 2 to 4 terms, exactly 2 predictions. marks is 2, 3 or 5. Every id must be a line on page ${Number(b.page) + 1}.`;
    return { messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], json: true, max: 1400 };
  },

  teach(b) {
    const sys = `You are the tutor inside a study app called Margin. You teach one page of a Class 9 textbook in short steps, pointing at the book as you go.\n\n${bookBlock(b)}\n\n${RULES}`;
    const user = `Teach page ${Number(b.page) + 1} in 3 to 5 short steps, in the order the page goes. Use the book's own worked example in one step. Return JSON:
{"steps":[{"say":"<what you say, max 300 characters>","point":["<1 or 2 line ids this step is about>"]}],
 "check":{"type":"choice","ask":"<one question to check understanding>","options":["<a>","<b>","<c>"],"answer":<index of the right option>,"ok":"<reply if right, one sentence>","no":"<reply if wrong, with the reason>"}}
For maths you may use {"type":"num","ask":"...","answer":<number>,"ok":"...","no":"..."} instead. Point only at ids on the page being taught.`;
    return { messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], json: true, max: 1600 };
  },

  solve(b) {
    const sys = `You are a careful maths tutor inside a study app called Margin. Check every step by substitution before you answer.\n\n${bookBlock(b)}\n\n${RULES}`;
    const user = `The student wants to solve this question from the book, one step at a time:
[${b.line?.id}] ${clip(b.line?.t, 600)}
Return JSON:
{"hint":"<a nudge that does not give the answer away>",
 "steps":[{"d":"<the working, as you would write it>","w":"<why, in plain words>"}],
 "ans":"<the final answer as you would write it>",
 "num":<the final answer if it is one number, else null>,
 "like":"<id of a line in one of the book's worked examples that uses the same method, or null>"}
2 to 6 steps. Substitute your answer back into the question to check it before you reply.`;
    return { messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], json: true, max: 1600, think: 'medium' };
  },

  quiz(b) {
    const think = 'medium';
    const n = Math.max(3, Math.min(8, Number(b.n) || 5));
    const sys = `You set practice questions inside a study app called Margin, using only what the book below teaches. Accuracy matters more than anything: check every answer.\n\n${bookBlock(b)}\n\n${RULES}`;
    const user = `The student asked: "${clip(b.request, 300)}".
Set ${n} questions on ${b.scope ? clip(b.scope, 300) : 'the page they have open'}. ${b.kind === 'predict' ? 'Make them likely exam questions (type "open").' : b.kind === 'revise' ? (b.maths ? 'About half "mcq" and half "num", plus one "open" word problem last.' : 'About half "mcq", the rest "open" questions worth 2 or 3 marks.') : b.maths ? 'Mostly "num" questions, plus one or two "mcq".' : 'Mostly "mcq" questions, plus one "open" question last.'}
Return JSON: {"note":"<empty, or one short sentence if the topic asked for is not in this book>","questions":[...]}.
Every question has every field. Fields a type does not use are "" or [] or 0.
- mcq: "options" has 3 or 4 choices, "answer" is the index of the right one, "why" explains it.
- num: asks for exactly ONE number (never yes or no, never a pair, never an equation). "answer" is that number (integer or terminating decimal). "show" is the answer as written (e.g. k = 7). "pre" is an optional label before the answer box (e.g. k =). "hint" and 2 to 4 "steps" of working.
- open: a written answer. "marks" is 2 or 3. "model" is a model answer of 2 to 4 sentences.
Before you answer, check every question in your reasoning:
- mcq: substitute or test EVERY option. Exactly one option may be right; change the others until they are clearly wrong.
- num: solve it yourself and make sure the answer is the only possible one. Avoid questions with more than one correct form (for example "the value of c" in standard form is not unique; fix a by saying "with a positive" or ask something else).
- open word problems: solve them fully. Counts of things (pencils, people, tickets) must come out as whole numbers; if they do not, change the numbers. The "model" answer must contain the checked result.
- Drop any question you are not sure about and write a different one.
Write NEW questions in your own words. Do not copy the book's exercise or example questions; test the same ideas with different numbers or situations.
"line" is the id of the line in the book that covers the idea, and must appear in the book above. Do not repeat these questions: ${clip((b.avoid || []).join(' | '), 1500) || 'none'}.`;
    return { messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], json: true, max: 3000, think };
  },

  mark(b) {
    const marks = Math.max(1, Math.min(5, Number(b.marks) || 2));
    const user = `A Class 9 student answered a ${marks}-mark question.
Question: ${clip(b.q, 600)}
Model answer: ${clip(b.model, 1200)}
Student's answer: ${clip(b.answer, 1500)}

Return JSON: {"score":<marks you would give, 0 to ${marks}, whole or half marks>,"feedback":"<at most 3 short sentences: what they got right and what is missing. Kind and direct. Plain text.>"}`;
    return { messages: [{ role: 'user', content: user }], json: true, max: 600, think: 'medium' };
  },
};


// Strict JSON shapes. gpt-oss models on Groq follow these exactly (structured outputs);
// other models fall back to plain JSON mode and the browser checks what comes back.
const str = { type: 'string' };
const num = { type: 'number' };
const obj = (props) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false });
const arr = items => ({ type: 'array', items });
const SCHEMAS = {
  explain: obj({ notes: arr(obj({ id: str, x: str, eg: str })) }),
  analyze: obj({
    summary: str,
    ideas: arr(obj({ t: str, line: str })),
    terms: arr(obj({ term: str, def: str, line: str })),
    predict: arr(obj({ q: str, marks: num, model: str, line: str })),
  }),
  teach: obj({
    steps: arr(obj({ say: str, point: arr(str) })),
    check: obj({ type: { type: 'string', enum: ['choice', 'num'] }, ask: str, options: arr(str), answer: num, ok: str, no: str }),
  }),
  solve: obj({ hint: str, steps: arr(obj({ d: str, w: str })), ans: str, num: { type: ['number', 'null'] }, like: { type: ['string', 'null'] } }),
  quiz: obj({
    note: str,
    questions: arr(obj({
      type: { type: 'string', enum: ['mcq', 'num', 'open'] }, q: str, options: arr(str), answer: num,
      show: str, pre: str, hint: str, steps: arr(str), why: str, marks: num, model: str, line: str,
    })),
  }),
  mark: obj({ score: num, feedback: str }),
};

// Line ids are for pointing, never for the student to read: strip "(s7)", "[m12, m13]", "line s4" from text fields.
const ID_FIELDS = new Set(['line', 'id', 'point', 'like']);
function scrub(v, key) {
  if (typeof v === 'string') return ID_FIELDS.has(key) ? v : v.replace(/\s*[\[(]\s*(?:lines?\s*)?[smu]\d+(?:\s*(?:,|and|-|–)\s*[smu]?\d+)*\s*[\])]/gi, '').replace(/\blines?\s+[smu]\d+\b/gi, 'the book');
  if (Array.isArray(v)) return ID_FIELDS.has(key) ? v : v.map(x => scrub(x, ''));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrub(x, k)]));
  return v;
}

function clip(s, n) { return String(s ?? '').slice(0, n); }

async function verify(req) {
  const h = req.headers.authorization || req.headers.Authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw Object.assign(new Error('Sign in first.'), { status: 401 });
  try {
    const { payload } = await jwtVerify(token, JWKS, { issuer: `https://securetoken.google.com/${PROJECT_ID}`, audience: PROJECT_ID });
    if (!payload.sub) throw new Error('no sub');
    return payload.sub;
  } catch {
    throw Object.assign(new Error('Your sign-in has expired. Sign in again.'), { status: 401 });
  }
}

function limited(uid) {
  const now = Date.now();
  const list = (hits.get(uid) || []).filter(t => now - t < 60000);
  list.push(now);
  hits.set(uid, list);
  if (hits.size > 5000) hits.clear();
  return list.length > LIMIT_PER_MIN;
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > 200000) throw Object.assign(new Error('Too much text.'), { status: 413 }); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

// Try each model in turn. Busy (429), gone (404/400 decommissioned) or failing (5xx) moves on to the next.
async function groq(task, stream) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw Object.assign(new Error('The tutor is not set up yet (no GROQ_API_KEY).'), { status: 503 });
  let last = null;
  for (const model of MODELS) {
    const body = { model, messages: task.messages, temperature: task.json ? 0.2 : 0.4, max_tokens: task.max + (/gpt-oss|qwen/.test(model) ? 800 : 0), stream };
    if (/^openai\/gpt-oss/.test(model)) { body.reasoning_effort = task.think || 'low'; body.include_reasoning = false; }
    if (task.think === 'medium') body.max_tokens += 3000;
    if (/qwen/.test(model)) body.reasoning_format = 'hidden';
    if (task.schema && /^openai\/gpt-oss/.test(model)) body.response_format = { type: 'json_schema', json_schema: { name: 'margin', strict: true, schema: task.schema } };
    else if (task.json) body.response_format = { type: 'json_object' };
    let r;
    try {
      r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (e) { last = { status: 502, msg: 'Could not reach the AI.' }; continue; }
    if (r.ok) return { r, model };
    const text = await r.text().catch(() => '');
    last = { status: r.status, msg: text.slice(0, 300) };
    if (r.status === 401) throw Object.assign(new Error('The tutor key was refused.'), { status: 503 });
    // 400 can be a bad JSON generation on one model; the next model may manage it.
  }
  const busy = last?.status === 429;
  throw Object.assign(new Error(busy ? 'The tutor is busy right now. Try again in a few seconds.' : 'The tutor could not answer. Try again.'), { status: busy ? 429 : 502, detail: last?.msg });
}

function parseJson(text) {
  const asObj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : Array.isArray(v) ? v.find(x => x && typeof x === 'object' && !Array.isArray(x)) || null : null);
  try { return asObj(JSON.parse(text)); } catch {}
  const a = text.indexOf('{'), z = text.lastIndexOf('}');
  if (a >= 0 && z > a) { try { return asObj(JSON.parse(text.slice(a, z + 1))); } catch {} }
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
  try {
    const uid = await verify(req);
    if (limited(uid)) throw Object.assign(new Error('That was a lot of questions in one minute. Wait a moment and ask again.'), { status: 429 });
    const b = await readBody(req);
    const make = TASKS[b.task];
    if (!make) throw Object.assign(new Error('Unknown task.'), { status: 400 });
    const task = make(b);
    task.schema = SCHEMAS[b.task];

    if (!task.json) {
      // Stream plain text back to the browser as it arrives.
      const { r, model } = await groq(task, true);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('X-Margin-Model', model);
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim();
          buf = buf.slice(i + 1);
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (data === '[DONE]') continue;
          try {
            const d = JSON.parse(data).choices?.[0]?.delta?.content;
            if (d) res.write(d);
          } catch {}
        }
      }
      res.end();
      return;
    }

    // JSON tasks: one call, retried once on another model if the JSON came back broken.
    let out = null, model = '';
    for (let attempt = 0; attempt < 2 && !out; attempt++) {
      const g = await groq(task, false);
      model = g.model;
      const j = await g.r.json();
      out = parseJson(j.choices?.[0]?.message?.content || '');
    }
    if (!out) throw Object.assign(new Error('The tutor got muddled. Try again.'), { status: 502 });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Margin-Model', model);
    res.end(JSON.stringify(scrub(out, '')));
  } catch (e) {
    if (res.headersSent) { try { res.end(); } catch {} return; }
    res.statusCode = e.status || 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: e.status ? e.message : 'Something went wrong. Try again.' }));
  }
}
