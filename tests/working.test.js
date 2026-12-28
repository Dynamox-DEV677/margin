import test from 'node:test';
import assert from 'node:assert/strict';
import { checkWorking, equationIn } from '../src/working.js';

const run = (...lines) => checkWorking(lines.join('\n'));
const marks = (...lines) => run(...lines).map(r => r.mark).join(' ');
const last = (...lines) => run(...lines).at(-1);

test('correct working is ticked', () => {
  assert.equal(marks('3(x − 4) = 2x + 5', '3x − 12 = 2x + 5', 'x = 17'), 'start ok ok');
  assert.equal(marks('x² − 5x + 6 = 0', '(x − 2)(x − 3) = 0', 'x − 2 = 0 or x − 3 = 0', 'x = 2 or x = 3'), 'start ok ok ok');
  assert.equal(marks('x^2 = 9', 'x = ±3'), 'start ok');
  assert.equal(marks('2(x + 3) − x', '= 2x + 6 − x', '= x + 6'), 'start ok ok');
  assert.equal(marks('1/(√3 − √2)', '= √3 + √2'), 'start ok');
  assert.equal(marks('x = 10/2', '= 5'), 'start ok');
  assert.equal(marks('3x = 10', 'x = 3.33'), 'start ok');
  assert.equal(marks('2x = 2x + 5', '0 = 5'), 'start ok');
});

test('common slips are named, with the right line', () => {
  const slip = (lines, why, fix) => { const r = last(...lines); assert.equal(r.mark, 'wrong', lines.join(' | ')); assert.match(r.msg, why); assert.equal(r.fix, fix); };
  slip(['3(x − 4) = 2x + 5', '3x − 4 = 2x + 5'], /multiplies everything in the bracket/, '3x − 12 = 2x + 5');
  slip(['2x + 3 = 11', '2x = 14'], /added instead/, '2x = 8');
  slip(['2x + 3 = 11', '2x = 9'], /changes the answer/, '2x = 8');
  slip(['10 − (x − 3) = 4', '10 − x − 3 = 4'], /every sign inside/, '13 − x = 4');
  slip(['(x + 3)² = 25', 'x² + 9 = 25'], /middle term/, 'x² + 6x + 9 = 25');
  slip(['5x = 20', 'x = 15'], /divide by 5/, 'x = 4');
  slip(['2x + 6 = 10', 'x + 6 = 5'], /every term/, 'x + 3 = 5');
  slip(['1/2 + 1/3', '= 2/5'], /bottoms are not added/, '5/6');
  slip(['−2x > 6', 'x > −3'], /turns round/, 'x < −3');
  assert.match(last('12 × 7 = 82').msg, /84/);
});

test('a slip is reported once; the lines after it are carried', () => {
  assert.equal(marks('3(x − 4) = 2x + 5', '3x − 4 = 2x + 5', 'x = 9'), 'start wrong carried');
});

test('lost and extra answers', () => {
  assert.equal(marks('x² = 9', 'x = 3'), 'start partial');
  assert.equal(marks('x² = 5x', 'x = 5'), 'start partial');
  assert.equal(marks('x = 3', 'x² = 9', 'x = 3 or x = −3'), 'start ok wrong');     // squaring is allowed; keeping −3 is not
  assert.match(last('x/(x − 1) = 1/(x − 1)', 'x = 1').msg, /dividing by 0/);
});

test('two variables, the way the Maths chapter does it', () => {
  assert.equal(marks('4x + y = 9', 'x = 0', '4 × 0 + y = 9', 'y = 9', '(0, 9)', 'x = 2', '8 + y = 9', 'y = 1', '(2, 1)'), 'start ok ok ok ok ok ok ok ok');
  assert.equal(marks('x + 2y = 10', '2y = 10 − x', 'y = (10 − x) ÷ 2'), 'start ok ok');
  assert.equal(marks('2x = −5y + 3', '2x + 5y − 3 = 0'), 'start ok');
  assert.equal(marks('2x + 3y = k', 'x = 2, y = 1', '2 × 2 + 3 × 1 = k', 'k = 7'), 'start ok ok ok');
  assert.equal(marks('Let x be the number of notebooks', '40x + 15y = 200', 'Try x = 2: 80 + 15y = 200', 'so 15y = 120', 'y = 8 pens'), 'note start ok ok ok');
  assert.equal(last('2x = −5y + 3', '2x − 5y − 3 = 0').mark, 'wrong');
  assert.match(last('2y = 10 − x', 'y = 5 − x').msg, /Divide every term by 2/);
  assert.match(last('3x + 2y = 12', '(3, 2)').msg, /order matters/);
  assert.match(last('x + 2y = 10', '(3, 5)').msg, /13/);
  assert.equal(marks('x + y = 5, x − y = 1', '2x = 6', 'x = 3', 'y = 2'), 'start ok ok ok');
  assert.equal(marks('x + y = 5, x − y = 1', '2x = 4', 'x = 2'), 'start wrong carried');
});

test('the way students really write', () => {
  assert.equal(marks('2x + 3 = 11', '2x = 11 − 3 = 8', 'x = 8/2 = 4'), 'start ok ok');
  assert.equal(marks('a) 2x + 3 = 11', 'b) 2x = 8 (taking 3 away)', '3. X = 4'), 'start ok ok');
  assert.equal(marks('2x + 3 = 11', 'x = 4', '2 × 4 + 3 = 11'), 'start ok ok');
  assert.equal(marks('x + 2y = 10', 'x = 0, then 2y = 10, so y = 5', 'y = 0, so x = 10'), 'start ok ok');
  assert.equal(marks('y = 2x + 1', 'x = 1, y = 3', 'x = 2, y = 6'), 'start ok wrong');
  assert.equal(marks('Cost = 40x + 15y', '40x + 15y = 1,000', '8x + 3y = 200'), 'note start ok');
  assert.match(last('5 − 2x = 1', '−2x = −4', 'x = −2').msg, /Check the sign/);
  assert.match(last('x/3 + 2 = 5', 'x + 2 = 15').msg, /multiply by 3/);
  assert.equal(last('2x + 3 = 11', '2x = 11 − 3 = 9').mark, 'wrong');
});

test('it says so when it is not sure, and never marks that wrong', () => {
  for (const l of [['x + 2y = 10', '2y = 10'], ['1/2x = 4', 'x = 8'], ['x + ', 'x = 3'], ['sin(x) = 1', 'x = 90'], ['x = 2', 'k = 4'], ['√x = 3', 'x = 9'], ['x^3 + x + 1 = 0', 'x = 1']])
    for (const r of run(...l).slice(1)) assert.equal(r.mark, 'unsure', l.join(' | '));
  assert.equal(marks('so that is the answer'), 'note');
  assert.deepEqual(checkWorking(''), []);
});

test('an empty line starts a new question', () => {
  assert.deepEqual(run('x + 3 = 7', 'x = 4', '', 'y = 3x', 'y/3 = x').map(r => r.mark), ['start', 'ok', 'start', 'ok']);
});

test('finds the equation in a question', () => {
  assert.equal(equationIn('Check whether (2, 3) is a solution of 3x + 2y = 12.'), '3x + 2y = 12');
  assert.equal(equationIn('Find two solutions of x − 3y = 6.'), 'x − 3y = 6');
  assert.equal(equationIn('Write 2x = −5y + 3 in the form ax + by + c = 0 and state a, b and c.'), '2x = −5y + 3');
  assert.equal(equationIn('A taxi charges ₹30 for the first kilometre and ₹12 for each kilometre after that.'), '');
  assert.equal(equationIn('Solve x + y = 5 and x − y = 1.'), '');
});

// ---- random problems, judged against plain substitution ----
let seed = 7;
const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
const nz = n => { let v = 0; while (!v) v = rnd(2 * n + 1) - n; return v; };
const sg = n => (n < 0 ? `− ${-n}` : `+ ${n}`);

test('random correct working is never marked wrong', () => {
  for (let i = 0; i < 1500; i++) {
    const x = nz(12), a = nz(9), b = nz(9), c = nz(9), d = nz(9), y = nz(9);
    if (a !== c) {
      const e = a * (x + b) - c * x;                                 // a(x + b) = cx + e
      const w = [`${a}(x ${sg(b)}) = ${c}x ${sg(e)}`, `${a}x ${sg(a * b)} = ${c}x ${sg(e)}`, `${a}x − (${c}x) = ${e} − (${a * b})`, `${a - c}x = ${e - a * b}`, `x = ${e - a * b}/${a - c}`, `x = ${x}`];
      if (e) assert.equal(marks(...w), 'start ok ok ok ok ok', w.join(' | '));
    }
    const k = a * x + b * y;
    const t = [`${a}x ${sg(b)}y = ${k}`, `${b}y = ${k} − (${a}x)`, `y = (${k} − (${a}x)) ÷ (${b})`, `x = ${x}`, `y = ${y}`, `(${x}, ${y})`];
    assert.equal(marks(...t), 'start ok ok ok ok ok', t.join(' | '));
    const q = [`x² ${sg(-(x + d))}x ${sg(x * d)} = 0`, `(x ${sg(-x)})(x ${sg(-d)}) = 0`, x === d ? `x = ${x}` : `x = ${x} or x = ${d}`];
    if (x + d) assert.equal(marks(...q), 'start ok ok', q.join(' | '));
  }
});

test('random wrong steps are never ticked', () => {
  for (let i = 0; i < 1500; i++) {
    const x = nz(12), a = nz(9), b = nz(9), off = nz(6), c = a * x + b, y = nz(9), k = a * x + b * y;
    assert.equal(last(`${a}x ${sg(b)} = ${c}`, `${a}x = ${c - b + off}`).mark, 'wrong');
    assert.equal(last(`${a}x = ${a * x}`, `x = ${x + off}`).mark, 'wrong');
    assert.equal(last(`${a}x ${sg(b)}y = ${k}`, `${b}y = ${k + off} − (${a}x)`).mark, 'wrong');
    assert.equal(last(`${a}x ${sg(b)}y = ${k}`, `(${x}, ${y + off})`).mark, 'wrong');
    assert.equal(last(`${a}(x ${sg(b)})`, `= ${a}x ${sg(a * b + off)}`).mark, 'wrong');
  }
});

test('odd typing never breaks it or hangs it', () => {
  const bits = ['x', 'y', '2', '(', ')', '=', '+', '-', '/', '^', '9', ' ', ',', '√', '.', '±', 'or', '<', '\n', '0', '²', 'so', ':', '÷'];
  const t = Date.now();
  for (let i = 0; i < 6000; i++) for (const r of checkWorking(Array.from({ length: 3 + rnd(26) }, () => bits[rnd(bits.length)]).join(''))) assert.ok(r.mark);
  checkWorking('('.repeat(3000) + 'x=1'); checkWorking('(x+1)^6^6^6 = 0\nx=1'); checkWorking('99999999999999^6^6=x\nx=1'); checkWorking('√999999937 = x\nx = 1');
  assert.ok(Date.now() - t < 15000);
});
