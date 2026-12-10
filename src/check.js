// Checks AI-written maths questions with real arithmetic, so a wrong question never reaches a student.
// Only handles what it can be sure of; anything it cannot read is left to the model's own checking.

// Turn "2x − 3y + 4" into a function of x and y. Returns null when the text is not plain linear maths.
export function compile(expr) {
  let e = String(expr).replace(/[−–—]/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  if (!e || /[^0-9xy+\-*/().]/.test(e)) return null;
  e = e.replace(/(\d|\))(?=[xy(])/g, '$1*').replace(/([xy])(?=[\d(xy])/g, '$1*');
  try {
    // eslint-disable-next-line no-new-func
    const f = new Function('x', 'y', `return (${e});`);
    const t = f(1.5, 2.5);
    return Number.isFinite(t) ? f : null;
  } catch { return null; }
}

// Find "left = right" with x and/or y in it, e.g. "x − 3y = 6" or "y = (12 − x) ÷ 2".
export function findEquation(text) {
  const t = String(text).replace(/[−–—]/g, '-');
  const re = /([-+0-9xy().\s*/×÷]*[xy][-+0-9xy().\s*/×÷]*|[-+0-9().\s*/×÷]+)=([-+0-9xy().\s*/×÷]+)/g;
  let m;
  while ((m = re.exec(t))) {
    const L = compile(m[1].trim()), R = compile(m[2].trim().replace(/[.)]+$/, s => s.includes(')') && (m[2].match(/\(/g) || []).length >= (m[2].match(/\)/g) || []).length ? s : ''));
    if (L && R && /[xy]/.test(m[1] + m[2])) return (x, y) => L(x, y) - R(x, y);
  }
  return null;
}

const PAIR = /^\s*\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)\s*$/;

// Returns the question (maybe with a fixed answer) or null to drop it.
export function checkQuestion(q) {
  const opts = (q.options || []).map(o => String(o).replace(/[−–—]/g, '-'));
  if (q.type === 'mcq' && opts.length >= 2 && opts.every(o => PAIR.test(o))) {
    const f = findEquation(q.q);
    if (!f) return q;
    const good = opts.map(o => { const [, a, b] = o.match(PAIR); return Math.abs(f(+a, +b)) < 1e-9; });
    const n = good.filter(Boolean).length;
    if (n !== 1) return null;            // none or several right: drop it
    return { ...q, answer: good.indexOf(true) };
  }
  if (q.type === 'num') {
    const a = +q.answer;
    if (!Number.isFinite(a)) return null;
    if (Math.abs(a * 1000 - Math.round(a * 1000)) > 1e-6) return null;   // not a terminating decimal (e.g. −0.666…)
    if (/\b(yes|no)\b|\bwhether\b/i.test(q.q) || /^(yes|no)\b/i.test(String(q.show || ''))) return null; // yes/no is not a number
  }
  return q;
}
