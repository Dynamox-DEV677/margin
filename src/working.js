// Checks a student's working line by line with exact arithmetic. No AI is involved.
// Each line is compared with the one above. When a step changes the answer, common slips are made on purpose
// to the line above; if one of them gives the student's line, that is the slip we name.
// It never guesses: a line it cannot read or be sure about is "unsure", not "wrong".

class Unsure extends Error {}
const unsure = msg => { throw new Unsure(msg); };

// ---------------------------------------------------------------- exact fractions
const abs = a => (a < 0n ? -a : a);
const gcd = (a, b) => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };
const Q = (n, d = 1n) => { if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return { n: n / g, d: d / g }; };
const ZERO = Q(0n), ONE = Q(1n), MINUS = Q(-1n);
const qAdd = (a, b) => Q(a.n * b.d + b.n * a.d, a.d * b.d);
const qMul = (a, b) => Q(a.n * b.n, a.d * b.d);
const qDiv = (a, b) => Q(a.n * b.d, a.d * b.n);
const qNum = a => Number(a.n) / Number(a.d);
const qText = a => (a.n < 0n ? '−' : '') + abs(a.n) + (a.d === 1n ? '' : '/' + a.d);

// ---------------------------------------------------------------- polynomials
// A Map from a monomial ("x^2 y", or "√3" for a root) to its fraction. Roots are kept as roots of primes,
// so √8 and 2√2 are the same thing.
const parts = key => (key ? key.split(' ').map(s => { const [n, e] = s.split('^'); return [n, Number(e || 1)]; }) : []);
const isRoot = n => n[0] === '√';
const konst = q => new Map(q.n ? [['', q]] : []);
const variable = n => new Map([[n, ONE]]);
function addTo(m, k, q) { const s = qAdd(m.get(k) || ZERO, q); if (s.n) m.set(k, s); else m.delete(k); }
const add = (a, b, k = ONE) => { const m = new Map(a); for (const [key, q] of b) addTo(m, key, qMul(q, k)); return m; };
const scale = (a, k) => add(new Map(), a, k);
function mul(a, b) {
  if (a.size * b.size > 400) unsure();
  const m = new Map();
  for (const [ka, qa] of a) for (const [kb, qb] of b) {
    const e = {};
    let q = qMul(qa, qb);
    for (const [n, x] of [...parts(ka), ...parts(kb)]) e[n] = (e[n] || 0) + x;
    for (const n of Object.keys(e)) if (isRoot(n)) { if (e[n] > 1) q = qMul(q, Q(BigInt(n.slice(1)) ** BigInt(e[n] >> 1))); e[n] %= 2; }
    addTo(m, Object.keys(e).filter(n => e[n]).sort().map(n => (e[n] > 1 ? `${n}^${e[n]}` : n)).join(' '), q);
  }
  return m;
}
const same = (a, b) => add(a, b, MINUS).size === 0;
const varsOf = m => new Set([...m.keys()].flatMap(k => parts(k).filter(([n]) => !isRoot(n)).map(([n]) => n)));
const degree = m => Math.max(0, ...[...m.keys()].map(k => parts(k).reduce((s, [n, e]) => s + (isRoot(n) ? 0 : e), 0)));
const plain = m => (m.size === 0 ? ZERO : m.size === 1 && m.has('') ? m.get('') : null);      // the fraction, if it is just a number
const evalAt = (m, at = {}) => [...m].reduce((s, [k, q]) => s + qNum(q) * parts(k).reduce((p, [n, e]) => p * (isRoot(n) ? Math.sqrt(+n.slice(1)) : at[n]) ** e, 1), 0);
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

function polyText(m) {
  if (!m.size) return '0';
  const deg = k => parts(k).reduce((s, [n, e]) => s + (isRoot(n) ? 0 : e), 0);
  const order = [...m].sort(([a], [b]) => deg(b) - deg(a) || (a < b ? -1 : 1)), up = order.findIndex(([, q]) => q.n > 0n);
  if (up > 0) order.unshift(...order.splice(up, 1));
  return order.map(([k, q], i) => {
    const size = { n: abs(q.n), d: q.d }, ps = parts(k);
    const body = [...ps.filter(([n]) => isRoot(n)), ...ps.filter(([n]) => !isRoot(n))].map(([n, e]) => n + (e === 1 ? '' : e === 2 ? '²' : e === 3 ? '³' : `^${e}`)).join('');
    const c = !body ? qText(size) : size.n === 1n && size.d === 1n ? '' : size.d === 1n ? qText(size) : `(${qText(size)})`;
    return (q.n < 0n ? (i ? ' − ' : '−') : i ? ' + ' : '') + c + body;
  }).join('');
}

// ---------------------------------------------------------------- reading maths
const WORDS2 = new Set(['so', 'is', 'if', 'as', 'to', 'of', 'in', 'we', 'it', 'no', 'at', 'an', 'be', 'do', 'on', 'my', 'up', 'or', 'rs']);
const hasWords = s => (s.replace(/sqrt/g, '').match(/[a-z]{2,}/g) || []).some(w => w.length > 2 || WORDS2.has(w));
function tidy(s) {
  return s.toLowerCase().replace(/[−–—]/g, '-').replace(/[×·∙⋅]/g, '*').replace(/÷/g, '/').replace(/²/g, '^2').replace(/³/g, '^3')
    .replace(/½/g, '(1/2)').replace(/¼/g, '(1/4)').replace(/¾/g, '(3/4)').replace(/[[{]/g, '(').replace(/[\]}]/g, ')').replace(/₹\s*/g, '').replace(/\brs\.?\s*(?=\d)/g, '')
    .replace(/<=|=</g, '≤').replace(/>=/g, '≥').replace(/\+\s*\/\s*-/g, '±')
    .replace(/(\d)\s+x\s+(?=\d)/g, '$1*');                        // 4 x 0 means 4 × 0
}

// expression text -> tree. Nodes: num, var, add (list of signed terms), mul, div, pow, root.
function parse(text) {
  const s = text.replace(/(\d),(?=\d{2,3}(?!\d))/g, '$1');
  if (/\/\s*\d+(?:\.\d+)?\s*[a-z(√]/.test(s)) unsure('This can be read two ways. Add brackets to show what is under the division, like (1/2)x or 1/(2x).');
  const T = s.match(/\d+(?:\.\d+)?|\.\d+|sqrt|[a-z]|[-+*/^()√]|\S/g) || [];
  let i = 0, depth = 0;
  const eat = t => (T[i] === t ? (i++, true) : false);
  function sum() {
    if (++depth > 40) unsure();
    const t = [];
    let sign = 1;
    while (T[i] === '-' || T[i] === '+') if (T[i++] === '-') sign = -sign;
    t.push({ s: sign, e: product() });
    while (T[i] === '-' || T[i] === '+') { sign = 1; while (T[i] === '-' || T[i] === '+') if (T[i++] === '-') sign = -sign; t.push({ s: sign, e: product() }); }
    depth--;
    return t.length === 1 && t[0].s === 1 ? t[0].e : { k: 'add', t };
  }
  function product() {
    let a = power();
    for (;;) {
      if (eat('*')) a = { k: 'mul', a, b: signed() };
      else if (eat('/')) a = { k: 'div', a, b: signed() };
      else if (T[i] && /^(?:\d|\.\d|[a-z(√]|sqrt)/.test(T[i])) {
        if (/^[\d.]/.test(T[i])) unsure();                         // "x 3" or "2 3": not something we can be sure of
        a = { k: 'mul', a, b: power() };
      } else return a;
    }
  }
  function signed() { let sign = 1; while (T[i] === '-' || T[i] === '+') if (T[i++] === '-') sign = -sign; const e = power(); return sign < 0 ? { k: 'add', t: [{ s: -1, e }] } : e; }
  function power() {
    let a = atom();
    while (eat('^')) { const n = T[i++]; if (!/^\d$/.test(n || '') || +n > 6) unsure(); a = { k: 'pow', a, n: +n }; }
    return a;
  }
  function atom() {
    const t = T[i++];
    if (t === undefined) unsure('This line looks unfinished.');
    if (/^[\d.]/.test(t)) {
      if (t.length > 14) unsure();
      const [w, f = ''] = t.split('.');
      return { k: 'num', v: Q(BigInt(w + f), 10n ** BigInt(f.length)) };
    }
    if (t === '√' || t === 'sqrt') return { k: 'root', a: atom() };
    if (/^[a-z]$/.test(t)) return { k: 'var', n: t };
    if (t === '(') { const e = sum(); if (!eat(')')) unsure('A bracket is not closed.'); return e; }
    return unsure();
  }
  const e = sum();
  if (i < T.length) unsure();
  return e;
}

// tree -> { n, d }: a polynomial over a polynomial. `dens` collects everything divided by, which must not be 0.
function value(e, dens = []) {
  const poly = n => ({ n, d: konst(ONE) });
  const over = (n, d) => { const c = plain(d); return c ? { n: scale(n, qDiv(ONE, c)), d: konst(ONE) } : { n, d }; };
  switch (e.k) {
    case 'num': return poly(konst(e.v));
    case 'var': return poly(variable(e.n));
    case 'add': return e.t.map(t => { const v = value(t.e, dens); return t.s < 0 ? { n: scale(v.n, MINUS), d: v.d } : v; })
      .reduce((a, b) => (same(a.d, b.d) ? over(add(a.n, b.n), a.d) : over(add(mul(a.n, b.d), mul(b.n, a.d)), mul(a.d, b.d))));
    case 'mul': { const a = value(e.a, dens), b = value(e.b, dens); return over(mul(a.n, b.n), mul(a.d, b.d)); }
    case 'div': {
      const a = value(e.a, dens), b = value(e.b, dens);
      if (!b.n.size) unsure('You cannot divide by 0.');
      dens.push(b.n);
      return over(mul(a.n, b.d), mul(a.d, b.n));
    }
    case 'pow': { const a = value(e.a, dens); let r = poly(konst(ONE)); for (let i = 0; i < e.n; i++) r = over(mul(r.n, a.n), mul(r.d, a.d)); return r; }
    default: {                                                      // a root of a number
      const a = value(e.a, dens), c = plain(a.n);
      if (!c || !plain(a.d) || c.n < 0n || c.n * c.d > 10n ** 9n) return unsure();
      let left = c.n * c.d, out = 1n, m = konst(ONE);
      for (let f = 2n; f * f <= left; f++) while (left % f === 0n) { left /= f; if (left % f === 0n) { left /= f; out *= f; } else m = mul(m, variable(`√${f}`)); }
      if (left > 1n) m = mul(m, variable(`√${left}`));
      return poly(scale(m, c.n ? Q(out, c.d) : ZERO));
    }
  }
}
const subst = (e, g) => (e.k === 'var' ? g[e.n] || e : e.k === 'add' ? { k: 'add', t: e.t.map(t => ({ s: t.s, e: subst(t.e, g) })) }
  : e.a ? { ...e, a: subst(e.a, g), ...(e.b ? { b: subst(e.b, g) } : {}) } : e);
const sameValue = (a, b) => same(mul(a.n, b.d), mul(b.n, a.d));
const valueText = v => (plain(v.d) ? polyText(v.n) : null);

// ---------------------------------------------------------------- equations
function equation(L, R, extra = {}) {
  const dens = [], l = value(L, dens), r = value(R, dens);
  const P = add(mul(l.n, r.d), mul(r.n, l.d), MINUS);
  return { L, R, l, r, P, dens, vars: new Set([...varsOf(l.n), ...varsOf(l.d), ...varsOf(r.n), ...varsOf(r.d)]), ...extra };
}
const given = (q, g) => (Object.keys(g).length ? equation(subst(q.L, g), subst(q.R, g), { lone: q.lone, places: q.places }) : q);
const number = q => ({ k: 'num', v: q });

// one equation is a multiple of the other
function proportional(P, S) {
  const split = m => { const o = new Map(); for (const [k, q] of m) { const ps = parts(k), v = ps.filter(([n]) => !isRoot(n)).map(([n, e]) => `${n}^${e}`).join(' '), r = ps.filter(([n]) => isRoot(n)).map(([n]) => n).join(' '); if (!o.has(v)) o.set(v, new Map()); addTo(o.get(v), r, q); } return o; };
  const a = split(P), b = split(S);
  if (a.size !== b.size || !a.size) return a.size === b.size;
  const [k0] = a.keys();
  if (!b.has(k0)) return false;
  return [...a].every(([k, c]) => b.has(k) && same(mul(c, b.get(k0)), mul(b.get(k), a.get(k0))));
}

// every real answer of an equation in one letter: 'all', or a list of { x, q } (q when it is an exact fraction), or null if unsure
function roots(eq, v) {
  if (eq.or) { const all = eq.or.map(e => roots(e, v)); return all.every(Array.isArray) ? uniq(all.flat()) : null; }
  if (!eq.P.size) return 'all';
  const c = [];
  for (const [k, q] of eq.P) { const ps = parts(k), d = ps.find(([n]) => n === v)?.[1] || 0; c[d] = add(c[d] || new Map(), new Map([[ps.filter(([n]) => n !== v).map(([n, e]) => (e > 1 ? `${n}^${e}` : n)).join(' '), q]])); }
  let p = Array.from({ length: c.length }, (_, i) => c[i] || new Map());
  const out = [], exact = p.every(plain) ? p.map(plain) : null;
  if (exact) {
    let e = exact;
    const at = r => e.reduceRight((s, k) => qAdd(qMul(s, r), k), ZERO);
    const take = r => { out.push({ x: qNum(r), q: r }); const n = []; let s = ZERO; for (let i = e.length - 1; i > 0; i--) { s = qAdd(qMul(s, r), e[i]); n[i - 1] = s; } e = n; };
    while (e.length > 1 && !e[0].n) take(ZERO);
    while (e.length > 3) {                                          // look for whole or fraction answers until a quadratic is left
      const m = e.reduce((l, q) => l * q.d / gcd(l, q.d), 1n), lo = abs(e[0].n * m / e[0].d), hi = abs(e.at(-1).n * m / e.at(-1).d);
      if (lo > 5000n || hi > 200n) return null;
      let hit = null;
      for (let a = 1n; a <= lo && !hit; a++) if (lo % a === 0n) for (let b = 1n; b <= hi && !hit; b++) if (hi % b === 0n) for (const s of [a, -a]) if (!at(Q(s, b)).n) { hit = Q(s, b); break; }
      if (!hit) return null;
      take(hit);
    }
    if (e.length === 2) out.push({ x: qNum(qDiv(qMul(e[0], MINUS), e[1])), q: qDiv(qMul(e[0], MINUS), e[1]) });
    if (e.length === 3) {
      const [C, B, A] = e, D = qAdd(qMul(B, B), qMul(Q(-4n), qMul(A, C))), rt = D.n >= 0n ? sqrtQ(D) : null, two = qMul(Q(2n), A);
      if (rt) for (const s of [rt, qMul(rt, MINUS)]) { const r = qDiv(qAdd(qMul(B, MINUS), s), two); out.push({ x: qNum(r), q: r }); }
      else if (D.n > 0n) for (const s of [1, -1]) out.push({ x: (-qNum(B) + s * Math.sqrt(qNum(D))) / qNum(two) });
    }
  } else {
    const [C, B = 0, A = 0] = p.map(m => evalAt(m));
    if (p.length > 3) return null;
    if (p.length === 2) out.push({ x: -C / B });
    if (p.length === 3) { const D = B * B - 4 * A * C; if (Math.abs(D) < 1e-9) out.push({ x: -B / (2 * A) }); else if (D > 0) for (const s of [1, -1]) out.push({ x: (-B + s * Math.sqrt(D)) / (2 * A) }); }
  }
  return uniq(out).filter(r => eq.dens.every(d => Math.abs(evalAt(d, { [v]: r.x })) > 1e-9));
}
const uniq = a => a.filter((r, i) => a.findIndex(o => near(o.x, r.x)) === i).sort((a, b) => a.x - b.x);
function sqrtQ(q) { const r = n => { const g = BigInt(Math.round(Math.sqrt(Number(n)))); return g * g === n ? g : null; }, a = r(q.n), b = r(q.d); return a === null || b === null ? null : Q(a, b); }
const has = (set, x) => set.some(r => near(r.x, x.x));
const within = (a, b) => a.every(x => has(b, x));
const rootText = r => (r.q ? qText(r.q) : `about ${String(+r.x.toFixed(3)).replace('-', '−')}`);
const listText = (v, a) => a.map(r => `${v} ${r.q ? '=' : 'is'} ${rootText(r)}`).join(' or ');

// ---------------------------------------------------------------- common slips
const terms = e => (e.k === 'add' ? e.t.flatMap(t => (t.e.k === 'add' && t.s > 0 ? terms(t.e) : [t])) : [{ s: 1, e }]);
const join = t => (t.length ? { k: 'add', t } : number(ZERO));
const times = (a, b) => ({ k: 'mul', a, b });
const show = e => valueText(value(e)) ?? 'that';
const flip = t => ({ s: -t.s, e: t.e });

// every single wrong rewrite inside an expression: yields [wrong tree, why]
function* rewrites(e) {
  if (e.k === 'mul') for (const [k, b] of [[e.a, e.b], [e.b, e.a]]) {
    const t = terms(b);
    if (b.k !== 'add' || t.length < 2 || k.k === 'add' && k.t.length > 1) continue;
    yield [join([{ s: t[0].s, e: times(k, t[0].e) }, ...t.slice(1)]), `${show(k)} multiplies everything in the bracket, not just ${show(join([t[0]]))}.`];
    if (evalSign(k) < 0) yield [join([{ s: t[0].s, e: times(k, t[0].e) }, ...t.slice(1).map(x => ({ s: -x.s, e: times(k, x.e) }))]), 'A minus outside the bracket changes every sign inside it.'];
  }
  if (e.k === 'div' && e.a.k === 'add' && e.a.t.length > 1) for (let i = 0; i < e.a.t.length; i++) {
    yield [join(e.a.t.map((t, j) => (j === i ? { s: t.s, e: { k: 'div', a: t.e, b: e.b } } : t))), `Divide every term by ${show(e.b)}, not just ${show(e.a.t[i].e)}.`];
  }
  if (e.k === 'pow' && e.n === 2 && e.a.k === 'add' && e.a.t.length === 2) {
    const [a, b] = e.a.t, sq = x => ({ k: 'pow', a: x, n: 2 });
    yield [join([{ s: 1, e: sq(a.e) }, { s: 1, e: sq(b.e) }]), 'Squaring a bracket gives a middle term too: (a + b)² = a² + 2ab + b².'];
    if (b.s < 0) yield [join([{ s: 1, e: sq(a.e) }, { s: -1, e: sq(b.e) }]), 'Squaring a bracket gives a middle term too: (a − b)² = a² − 2ab + b².'];
  }
  if (e.k === 'add') {
    for (let i = 0; i < e.t.length; i++) {
      const { s, e: x } = e.t[i], rest = y => join([...e.t.slice(0, i), ...y, ...e.t.slice(i + 1)]);
      if (s < 0 && x.k === 'add' && x.t.length > 1) yield [rest([flip(x.t[0]), ...x.t.slice(1)]), 'The minus sign belongs to the whole bracket, so every sign inside it changes.'];
      if (s < 0 && x.k === 'mul') for (const [k, b] of [[x.a, x.b], [x.b, x.a]]) if (b.k === 'add' && b.t.length > 1) yield [rest([{ s: -b.t[0].s, e: times(k, b.t[0].e) }, ...b.t.slice(1).map(t => ({ s: t.s, e: times(k, t.e) }))]), 'The minus sign belongs to the whole bracket, so every sign inside it changes.'];
    }
    if (e.t.length === 2 && e.t.every(t => t.e.k === 'div')) {
      const [a, b] = e.t;
      yield [{ k: 'div', a: join([{ s: a.s, e: a.e.a }, { s: b.s, e: b.e.a }]), b: join([{ s: 1, e: a.e.b }, { s: 1, e: b.e.b }]) }, 'To add or subtract fractions, make the bottom numbers the same first. The bottoms are not added.'];
    }
    for (let i = 0; i < e.t.length; i++) for (const [x, why] of rewrites(e.t[i].e)) yield [join([...e.t.slice(0, i), { s: e.t[i].s, e: x }, ...e.t.slice(i + 1)]), why];
  } else if (e.a) {
    for (const [x, why] of rewrites(e.a)) yield [{ ...e, a: x }, why];
    if (e.b) for (const [x, why] of rewrites(e.b)) yield [{ ...e, b: x }, why];
  }
}
const evalSign = k => { try { const c = plain(value(k).n); return c ? Number(c.n) : 1; } catch { return 1; } };

// wrong next lines for L = R: yields [L, R, why, right L, right R]
function* slips(L, R) {
  for (const [x, why] of rewrites(L)) yield [x, R, why, L, R];
  for (const [x, why] of rewrites(R)) yield [L, x, why, L, R];
  for (const [A, B, turn] of [[L, R, false], [R, L, true]]) {
    const out = (a, b, why, c, d) => (turn ? [b, a, why, d, c] : [a, b, why, c, d]);
    const t = terms(A), u = terms(B);
    if (t.length > 1) for (let i = 0; i < t.length; i++) {
      const rest = join(t.filter((_, j) => j !== i)), right = join([...u, flip(t[i])]), name = show(t[i].e);
      yield out(rest, join([...u, t[i]]), t[i].s < 0 ? `${name} is being taken away, so add it to both sides. It looks like it was taken away again.` : `${name} is being added, so take it away from both sides. It looks like it was added instead.`, rest, right);
      yield out(rest, B, `${name} went from one side only. Whatever you do to one side, do to the other.`, rest, right);
    }
    const p = value(A), b = value(B), v = [...varsOf(p.n)];
    if (v.length !== 1 || !plain(p.d) || degree(p.n) !== 1) continue;
    const a = p.n.get(v[0]), c = plain(b.d) && plain(b.n), X = { k: 'var', n: v[0] };
    if (!a || a.n === a.d) continue;
    if (p.n.size === 1 && u.length > 1) {
      const k = number(a), all = { k: 'div', a: B, b: k };
      for (let i = 0; i < u.length; i++) yield out(X, join(u.map((x, j) => (j === i ? { s: x.s, e: { k: 'div', a: x.e, b: k } } : x))), `Divide every term by ${qText(a)}, not just ${show(u[i].e)}.`, X, all);
    }
    if (!p.n.has('') && c && p.n.size === 1) {
      const right = number(qDiv(c, a)), says = `${polyText(p.n)} means ${qText(a)} times ${v[0]}`;
      yield out(X, number(qMul(qDiv(c, a), MINUS)), `Check the sign: ${qText(c)} ÷ ${a.n < 0n ? `(${qText(a)})` : qText(a)} is ${qText(qDiv(c, a))}.`, X, right);
      yield out(X, number(qAdd(c, qMul(a, MINUS))), `${says}, so divide by ${qText(a)}. Do not subtract it.`, X, right);
      yield out(X, number(qMul(c, a)), `${says}, so divide by ${qText(a)}. It looks like you multiplied.`, X, right);
      if (c.n) yield out(X, number(qDiv(a, c)), `The division is upside down. It should be ${qText(c)} ÷ ${qText(a)}.`, X, right);
    }
    if (p.n.size === 2 && p.n.has('')) {
      const k = number(a), whole = join([{ s: 1, e: X }, { s: 1, e: number(qDiv(p.n.get(''), a)) }]), r = { k: 'div', a: B, b: k };
      yield out(join([{ s: 1, e: X }, { s: 1, e: number(p.n.get('')) }]), r, abs(a.n) === 1n ? `When you multiply by ${qText(qDiv(ONE, a))}, multiply every term on both sides, not just ${polyText(new Map([[v[0], a]]))}.` : `When you divide by ${qText(a)}, divide every term on both sides, not just ${polyText(new Map([[v[0], a]]))}.`, whole, r);
    }
  }
}
function findSlip(prev, cur) {
  const list = [];
  for (const s of slips(prev.L, prev.R)) { try { list.push([equation(s[0], s[1]), s]); } catch (e) { if (!(e instanceof Unsure)) throw e; } if (list.length > 300) break; }
  const sides = q => sameValue(q.l, cur.l) && sameValue(q.r, cur.r) || sameValue(q.l, cur.r) && sameValue(q.r, cur.l);
  const hit = list.find(([q]) => sides(q)) || list.find(([q]) => q.P.size && proportional(q.P, cur.P));
  if (!hit) return null;
  const [, , why, l, r] = hit[1], a = valueText(value(l)), b = valueText(value(r));
  return { msg: why, fix: a && b ? `${a} = ${b}` : null };
}

// ---------------------------------------------------------------- one line at a time
const OPS = /([=<>≤≥≠])/;
const LEAD = /^\s*(?:(?:so|then|therefore|hence|thus|now|put|let|take|try|when|if|since|check|and|we get|we have|which gives|this gives|that gives|gives|or|the equation is|answer|ans|lhs|rhs|step \d+)\b[\s:.,]*|[∴⇒→]\s*|=>\s*|->\s*|\(?\d{1,2}[).]\s+(?=\S*[a-z(=])|\(?(?:[a-h]|i{1,3}|iv)\)\s+)+/;

// split at commas and joining words that are not inside brackets
function pieces(s) {
  const out = [''];
  let d = 0;
  for (const t of s.split(/(\(|\)|;|⇒|→|=>|->|∴|:(?=\s)|,(?!\d{2,3}(?!\d))|\b(?:so|then|and|therefore|hence|which gives|we get)\b)/)) {
    if (t === '(') d++; else if (t === ')') d--;
    if (!d && /^(?:[;,⇒→∴:]|=>|->|so|then|and|therefore|hence|which gives|we get)$/.test(t || '')) out.push(''); else out[out.length - 1] += t || '';
  }
  return out.map(x => x.replace(LEAD, '').replace(/[.\s]+$/, '').trim()).filter(Boolean);
}
const PAIR = /^\(([^(),]+|[^,]*\([^,]*\)[^,]*),([^,]+)\)$/;
const lone = e => (e.k === 'var' ? e.n : null);
const isConst = e => { try { const v = value(e); return !varsOf(v.n).size && !varsOf(v.d).size; } catch { return false; } };
const places = s => (/^\s*-?\d*\.(\d+)\s*$/.exec(s)?.[1].length || 0);

// one piece of text -> a statement
function read(s) {
  if (/^[a-z\s]{3,}=/.test(s) && hasWords(s.split('=')[0])) return { k: 'note' };      // "cost = 40x"
  s = s.replace(/\(([^()]*)\)\s*$/, (all, t) => (hasWords(t) ? '' : all)).replace(/(\d)\s+[a-z]{3,}[a-z\s]*$/, '$1').trim();                // "y = 8 pens"
  const pair = s.replace(/\s/g, '').match(PAIR);
  if (pair) return { k: 'pair', a: parse(pair[1]), b: parse(pair[2]) };
  if (hasWords(s.replace(/\bor\b/g, ''))) return /[=<>≤≥]/.test(s) && /\d/.test(s) ? unsure() : { k: 'note' };   // words, or maths we don't know such as sin(x) = 1
  if (/\bor\b|±/.test(s)) {
    let head = '';
    const each = s.split(/\bor\b/).flatMap(t => (t.includes('±') ? [t.replace('±', '+'), t.replace('±', '-')] : [t])).map(t => {
      if (t.includes('=')) head = t.split('=')[0]; else t = `${head}=${t}`;
      const q = t.split('='); if (q.length !== 2) unsure();
      return eqOf(q[0], q[1]);
    });
    const v = new Set(each.flatMap(e => [...e.vars]));
    if (v.size !== 1) unsure();
    return { k: 'eq', eq: { or: each, vars: v, lone: each.every(e => e.lone) ? [...v][0] : null, P: null } };
  }
  const bits = s.split(OPS).map(t => t.trim());
  if (bits.length === 1) return { k: 'expr', e: parse(s) };
  const cont = bits[0] === '', sides = bits.filter((_, i) => i % 2 === 0), ops = bits.filter((_, i) => i % 2);
  if (ops.length > 1 && ops.some(o => o !== '=')) unsure();
  if (ops[0] !== '=') { if (cont) unsure(); return { k: ops[0] === '≠' ? 'ne' : 'ineq', op: ops[0], eq: eqOf(sides[0], sides[1]) }; }
  if (cont) return { k: 'cont', sides: sides.slice(1).map(parse), places: places(sides.at(-1)) };
  if (sides.length === 2) return { k: 'eq', eq: eqOf(sides[0], sides[1]) };
  return { k: 'chain', sides: sides.map(parse), places: places(sides.at(-1)) };
}
function eqOf(l, r) {
  const L = parse(l), R = parse(r), v = lone(L) && isConst(R) ? L.n : lone(R) && isConst(L) ? R.n : null;
  return equation(L, R, { lone: v, places: places(r) || places(l) });
}

const rounded = (a, b, dp) => dp > 0 && Math.abs(a - b) <= 0.5 * 10 ** -dp + 1e-12;
const ok = (msg, more) => ({ mark: 'ok', msg, ...more });
const wrong = (msg, fix, more) => ({ mark: 'wrong', msg, fix, ...more });
const dunno = msg => ({ mark: 'unsure', msg: msg || 'I can’t check this line, so I’m not marking it.' });
const fresh = () => ({ base: null, baseBad: false, first: null, prev: null, given: {}, bad: false, done: false, sys: null, expr: null, ineq: null, stuck: false });

// numbers only: is it true?
function sums(L, R, dp = 0) {
  const a = value(L), b = value(R);
  if (sameValue(a, b)) return ok();
  const x = evalAt(a.n) / evalAt(a.d), y = evalAt(b.n) / evalAt(b.d);
  if (rounded(x, y, dp)) return ok('Rounded.');
  const t = valueText(a), u = valueText(b);
  return t && u ? wrong(`The two sides are not equal: the left side comes to ${t} and the right side comes to ${u}.`) : wrong('The two sides are not equal.');
}

function start(st, q) { st.first = st.prev = st.base = q; return { mark: 'start' }; }

const given0 = st => Object.fromEntries(Object.entries(st.given).map(([k, e]) => [k, evalAt(value(e).n)]));
function judgeEq(st, q) {
  if (st.sys) return judgeSystem(st, q);
  if (!st.prev) {
    if (!q.or && !q.vars.size) return sums(q.L, q.R, q.places);
    return start(st, q);
  }
  const many = st.base && !st.base.or && st.base.vars.size > 1;
  // choosing a value for one letter, as in "x = 0"
  if (q.lone && !q.or && many && st.base.vars.has(q.lone)) {
    const v = q.lone, val = q.L.k === 'var' ? q.R : q.L, old = st.given[v];
    if (st.done && st.done.v === v && sameValue(st.done.val, value(val))) return ok();
    if (old && sameValue(value(old), value(val))) return ok();
    if (old || st.done || given(st.prev, st.given).vars.size > 1) {
      if (old || st.done) { st.done = false; st.given = {}; st.prev = st.base; st.bad = st.baseBad; }
      st.given = { ...st.given, [v]: val };
      return ok(`You chose this value for ${v}.`);
    }
  }
  const p = st.prev.or ? st.prev : given(st.prev, st.given), c = q.or ? q : given(q, st.given);
  const settle = r => {
    if (r.mark === 'unsure') return r;
    const carried = st.bad && (r.mark === 'ok');
    if (r.mark === 'wrong') st.bad = true;
    st.prev = q;
    if (q.lone && !q.or && r.mark === 'ok' && Object.keys(st.given).length) st.done = { v: q.lone, val: value(q.L.k === 'var' ? q.R : q.L) };
    if (!q.or && !Object.keys(st.given).length && q.vars.size > 1) { st.base = q; st.baseBad = st.bad; }
    return carried ? { mark: 'carried', msg: 'This follows from your line above, but it carries the earlier slip with it.' } : r;
  };
  if (!c.or && !c.vars.size) {
    const r = sums(c.L, c.R, q.places), v = [...p.vars];
    if (r.mark === 'wrong' && v.length === 1 && roots(p, v[0])?.length === 0) return ok('This can never be true, so there is no solution.');
    return r;
  }
  if (!p.or && !c.or && p.P.size && proportional(p.P, c.P) && (c.dens.length + p.dens.length === 0 || c.vars.size > 1)) return settle(ok());
  const extra = [...c.vars].find(v => !p.vars.has(v)), gone = [...p.vars].find(v => !c.vars.has(v));
  if (extra) return dunno(`${extra} is not in the line above. If this is a new question, leave an empty line before it.`);
  if (gone) return dunno(`${gone} is missing from this line. If you put a number in for ${gone}, write that first, like ${gone} = 0.`);

  if (c.vars.size === 1) {
    const v = [...c.vars][0], a = roots(p, v), b = roots(c, v);
    if (a === null || b === null) return dunno();
    if (a === 'all' || b === 'all') return a === b ? settle(ok()) : settle(wrong(a === 'all' ? `The line above is true for every value of ${v}, but this one is not.` : `This line is true for every value of ${v}, but the line above is not.`));
    const f = !st.bad && !st.first.or ? given(st.first, st.given) : null, top = f && f.vars.size === 1 && f.vars.has(v) ? roots(f, v) : null;
    const equal = within(a, b) && within(b, a);
    if (q.lone && Array.isArray(top)) {                             // an answer has to fit the first line too
      if (top.length === b.length && within(b, top)) return settle(ok());
      const zero = b.find(x => st.first.dens.some(d => Math.abs(evalAt(d, { ...given0(st), [v]: x.x })) < 1e-9));
      if (zero) return settle(wrong(`${listText(v, [zero])} would mean dividing by 0 in your first line, so it cannot be an answer.`, top.length ? listText(v, top) : null));
      const stray = b.filter(x => !has(top, x));
      if (within(b, a) && stray.length) return settle(wrong(`${listText(v, stray)} fits the line above but not your first line. It came in on the way, so leave it out.`, top.length ? listText(v, top) : null));
    }
    if (equal) return settle(ok());
    if (q.lone && b.length === 1 && a.some(x => rounded(x.x, b[0].x, q.places))) return settle(a.length === 1 ? ok('Rounded.') : { mark: 'partial', msg: 'That works, but it is not the only answer.', fix: listText(v, a) });
    if (b.length && within(b, a)) {
      const lost = a.filter(x => !has(b, x));
      return settle({ mark: 'partial', msg: `${q.lone ? 'That works, but it is not the only answer' : 'This step loses an answer'}. ${a.length === 2 && near(a[0].x, -a[1].x) ? 'A square hides a sign, so look for a positive and a negative.' : `Look for another value of ${v} that fits the line above.`}`, fix: q.lone ? listText(v, a) : `${listText(v, lost)} works too` });
    }
    if (a.length && within(a, b) && !q.lone) return settle({ mark: 'ok', msg: `This also lets in ${listText(v, b.filter(x => !has(a, x)))}, which does not fit the line above. Check your answers in the first line at the end.` });
    const s = !p.or && !c.or ? findSlip(p, c) : null;
    if (s) return settle(wrong(s.msg, s.fix));
    return settle(wrong(`This step changes the answer. Check what you did to each side.`, repair(c, v, a)));
  }
  const s = findSlip(p, c);
  if (s) return settle(wrong(s.msg, s.fix));
  if (degree(p.P) > 1 || degree(c.P) > 1) return dunno();
  return settle(wrong('This is not the line above rearranged. Check what you did to each side. (If it is a second equation, put both on your first line with a comma between them.)'));
}

// keep the student's side with the letter and correct the number on the other side
function repair(c, v, want) {
  if (want.length === 1 && want[0].q && !c.or) for (const [A, B, t] of [[c.l, c.r, false], [c.r, c.l, true]]) {
    if (!varsOf(A.n).has(v) || !plain(A.d) || varsOf(B.n).size || !plain(B.d)) continue;
    const x = plain([...A.n].reduce((m, [k, q]) => add(m, scale(parts(k).reduce((s, [n, e]) => { for (let i = 0; i < e; i++) s = mul(s, n === v ? konst(want[0].q) : variable(n)); return s; }, konst(ONE)), q)), new Map()));
    if (x) return t ? `${qText(x)} = ${polyText(A.n)}` : `${polyText(A.n)} = ${qText(x)}`;
  }
  return want.length ? listText(v, want) : null;
}

function judgeSystem(st, q) {
  if (q.or) return dunno();
  const g = Object.fromEntries(Object.entries(st.sys).map(([k, x]) => [k, number(x)]));
  if ([...q.vars].some(v => !g[v])) return dunno();
  if (!q.vars.size) return sums(q.L, q.R, q.places);
  const c = equation(subst(q.L, g), subst(q.R, g)), was = st.prev;
  st.prev = q;
  if (!c.P.size) return ok();
  if (q.lone && rounded(qNum(st.sys[q.lone]), evalAt(q.P, { ...Object.fromEntries(Object.entries(st.sys).map(([k, x]) => [k, qNum(x)])) }) + qNum(st.sys[q.lone]), 0)) return ok();
  if (st.bad && was.P && proportional(was.P, q.P)) return { mark: 'carried', msg: 'This follows from your line above, but it carries the earlier slip with it.' };
  if (st.bad) return { mark: 'carried', msg: 'This does not fit the equations you started from. Fix the earlier slip first.' };
  st.bad = true;
  for (const e of [was, ...st.eqs]) { const s = findSlip(e, q); if (s) return wrong(s.msg, s.fix); }
  return wrong('This does not fit both of the equations you started from. Check this step.', q.lone ? `${q.lone} = ${qText(st.sys[q.lone])}` : null);
}
function makeSystem(eqs) {                                           // two linear equations in the same two letters
  const v = [...new Set(eqs.flatMap(e => [...e.vars]))].sort();
  if (eqs.length !== 2 || v.length !== 2 || eqs.some(e => e.or || degree(e.P) !== 1 || [...e.P.keys()].some(k => /√/.test(k)))) return null;
  const [[a, b, c], [d, e, f]] = eqs.map(q => [q.P.get(v[0]) || ZERO, q.P.get(v[1]) || ZERO, qMul(q.P.get('') || ZERO, MINUS)]);
  const sub = (x, y) => qAdd(x, qMul(y, MINUS)), D = sub(qMul(a, e), qMul(b, d));
  return D.n ? { [v[0]]: qDiv(sub(qMul(c, e), qMul(b, f)), D), [v[1]]: qDiv(sub(qMul(a, f), qMul(c, d)), D) } : null;
}

function judgePair(st, s) {
  const eqs = st.sys ? st.eqs : st.first && !st.first.or ? [st.first] : [], v = [...new Set(eqs.flatMap(e => [...e.vars]))].sort();
  if (v.length !== 2 || !isConst(s.a) || !isConst(s.b)) return dunno();
  const put = (a, b) => eqs.map(e => equation(subst(e.L, { [v[0]]: a, [v[1]]: b }), subst(e.R, { [v[0]]: a, [v[1]]: b })));
  const bad = put(s.a, s.b).find(e => e.P.size);
  if (!bad) return ok(`It fits: both sides come to ${valueText(put(s.a, s.b)[0].l) ?? 'the same number'}.`);
  if (put(s.b, s.a).every(e => !e.P.size)) return wrong(`The order matters: ${v[0]} comes first, then ${v[1]}. These two are the wrong way round.`, `(${show(s.b)}, ${show(s.a)})`);
  return wrong(`Put ${v[0]} = ${show(s.a)} and ${v[1]} = ${show(s.b)} into your ${st.sys ? 'equations' : 'first line'}: one side comes to ${valueText(bad.l)} and the other to ${valueText(bad.r)}.`);
}

function judgeExpr(st, e, dp = 0) {
  const now = value(e);
  if (!st.expr) { st.expr = e; return { mark: 'start' }; }
  const old = value(st.expr), was = st.expr;
  st.expr = e;
  const nums = !varsOf(old.n).size && !varsOf(old.d).size && !varsOf(now.n).size && !varsOf(now.d).size;
  if (sameValue(old, now) || nums && rounded(evalAt(old.n) / evalAt(old.d), evalAt(now.n) / evalAt(now.d), dp)) return st.bad ? { mark: 'carried', msg: 'This follows from your line above, but it carries the earlier slip with it.' } : ok(sameValue(old, now) ? '' : 'Rounded.');
  st.bad = true;
  let why = null;
  for (const [x, w] of rewrites(was)) { try { if (sameValue(value(x), now)) { why = w; break; } } catch (err) { if (!(err instanceof Unsure)) throw err; } }
  return wrong(why || 'This is not equal to the line above.', valueText(old));
}

function judgeIneq(st, s) {
  const { eq, op } = s, v = [...eq.vars];
  const a = v.length === 1 && degree(eq.P) === 1 && !eq.dens.some(d => varsOf(d).size) ? eq.P.get(v[0]) : null;
  if (!a || [...eq.P.keys()].some(k => /√/.test(k))) return dunno();
  const turn = { '<': '>', '>': '<', '≤': '≥', '≥': '≤' }, dir = a.n < 0n ? turn[op] : op, at = qDiv(qMul(eq.P.get('') || ZERO, MINUS), a), now = { v: v[0], at, dir, eq, neg: a.n < 0n }, was = st.ineq;
  if (!was && st.prev) return dunno();
  st.ineq = now;
  if (!was) return { mark: 'start' };
  if (was.v !== now.v) return dunno();
  const fix = `${was.v} ${was.dir} ${qText(was.at)}`, hit = was.at.n === at.n && was.at.d === at.d;
  if (hit && was.dir === dir) return st.bad ? { mark: 'carried', msg: 'This follows from your line above, but it carries the earlier slip with it.' } : ok();
  st.bad = true;
  if (hit && turn[was.dir] === dir) return wrong(was.neg ? 'When you multiply or divide by a negative number, the sign turns round.' : 'The sign now points the wrong way.', fix);
  if (hit) return wrong(`${was.dir} and ${dir} are different: one of them includes ${qText(at)} and the other does not.`, fix);
  const slip = findSlip(was.eq, eq);
  return wrong(slip?.msg || 'This step changes the answer. Check what you did to each side.', fix);
}

function judge(st, s) {
  if (s.k === 'note') return { mark: 'note' };
  if (s.k === 'pair') return judgePair(st, s);
  if (s.k === 'ne') { const r = given(s.eq, st.given); return r.vars.size ? dunno() : r.P.size ? ok() : wrong('These two are equal.'); }
  if (s.k === 'ineq') return judgeIneq(st, s);
  if (s.k === 'expr') return st.prev || st.ineq ? dunno() : judgeExpr(st, s.e);
  if (s.k === 'cont') {                                              // "= 5" carries on from the line above
    if (st.expr) return worst(s.sides.map(e => judgeExpr(st, e, s.places)));
    if (!st.prev?.L) return dunno();
    return worst(s.sides.map(e => judgeEq(st, equation(st.prev.L, e, { lone: lone(st.prev.L) && isConst(e) ? st.prev.L.n : null, places: s.places }))));
  }
  if (s.k === 'chain') {
    const [L, ...rest] = s.sides, v = lone(L);
    if (!v && (isConst(L) || !rest.every(isConst))) { if (st.prev) return worst(rest.map((e, i) => (isConst(s.sides[i]) && isConst(e) ? sums(s.sides[i], e, s.places) : dunno()))); return worst([L, ...rest].map(e => judgeExpr(st, e, s.places))); }
    return worst(rest.map((e, i) => { const q = equation(L, e, { lone: v && isConst(e) ? v : null, places: i === rest.length - 1 ? s.places : 0 }); return i && isConst(rest[i - 1]) && isConst(e) ? sums(rest[i - 1], e, q.places) : judgeEq(st, q); }));
  }
  if (st.ineq || st.expr && s.eq.vars.size) return dunno('I can’t compare this with the line above. If this is a new question, leave an empty line before it.');
  return judgeEq(st, s.eq);
}
const RANK = ['wrong', 'partial', 'unsure', 'carried', 'start', 'ok', 'note'];
const worst = a => a.reduce((x, y) => (RANK.indexOf(y.mark) < RANK.indexOf(x.mark) ? y : y.mark === x.mark && (y.mark === 'ok' || !x.msg) ? y : x));

// The whole page of working. Returns one result per non-empty line:
// { src, mark, msg, fix }. mark: start (what you began with), ok, wrong, partial (right but not finished),
// carried (right, but from a wrong line), unsure (not checked) or note (words).
export function checkWorking(text) {
  const out = [];
  let st = fresh();
  for (const raw of String(text).slice(0, 4000).split('\n').slice(0, 60)) {
    if (!raw.trim()) { st = fresh(); continue; }
    let r;
    try {
      if (st.stuck) unsure('I couldn’t read your first line, so I can’t compare this one with it.');
      let list = pieces(tidy(raw)).map(read);
      // "x = 2, x = 3" or "x = 2, 3" after an equation with several answers means "or"
      const eqs = list.filter(s => s.k === 'eq').map(s => s.eq), letters = new Set(eqs.flatMap(e => [...e.vars]));
      if (list.length > 1 && letters.size === 1 && eqs[0].lone && list.every(s => s.k === 'eq' && !s.eq.or || s.k === 'expr' && isConst(s.e))) {
        const v = [...letters][0];
        list = [{ k: 'eq', eq: { or: list.map(s => s.eq || equation({ k: 'var', n: v }, s.e, { lone: v })), vars: letters, lone: v, P: null } }];
      } else if (list.length > 1 && letters.size === 1 && st.prev && eqs.length === list.length && eqs.every(e => !e.or) && roots(st.prev.or ? st.prev : given(st.prev, st.given), [...letters][0])?.length > 1) {
        list = [{ k: 'eq', eq: { or: eqs, vars: letters, lone: null, P: null } }];
      }
      const sys = !st.prev && !st.expr && eqs.length === 2 && list.length === 2 && eqs.every(e => e.vars.size === 2) ? makeSystem(eqs) : null;
      if (sys) { st.sys = sys; st.eqs = eqs; st.first = st.prev = eqs[1]; r = { mark: 'start' }; }
      else r = list.length ? worst(list.map(s => judge(st, s))) : { mark: 'note' };
    } catch (e) {
      if (!(e instanceof Unsure)) console.warn('[margin] working check', e);
      r = dunno(e instanceof Unsure ? e.message : '');
      if (!st.first && !st.expr && !st.ineq) st.stuck = true;
    }
    out.push({ src: raw.trim(), mark: r.mark, msg: r.msg || '', fix: r.fix || '' });
  }
  return out;
}

// The one equation in a question from the book, to start the working with. '' when there is none, or more than one.
export function equationIn(text) {
  const found = [...String(text).replace(/(\d),(?=\d{2,3}\b)/g, '$1').replace(/\bax\s*\+\s*by(?:\s*\+\s*c)?\s*=\s*[c0]/g, ' the form ').matchAll(/(?<![A-Za-z])(?:[a-z](?![A-Za-z])|\d+(?:\.\d+)?|[-+−–×÷*/^²³√().\s])*[a-z\d)²³]\s*=\s*(?:[a-z](?![A-Za-z])|\d+(?:\.\d+)?|[-+−–×÷*/^²³√()\s])+/g)]
    .map(m => m[0].trim()).filter(s => { try { const q = read(tidy(s)); return q.k === 'eq' && q.eq.vars.size && !q.eq.lone; } catch { return false; } });
  return found.length === 1 ? found[0] : '';
}
