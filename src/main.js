import './style.css';
import { BOOKS, bookText, bookFromText, samplePages, pagesAbout } from './books.js';
import { askJson, askStream, errText } from './ai.js';
import * as fb from './firebase.js';
import { checkQuestion } from './check.js';
import { checkWorking, equationIn } from './working.js';

// ---------------------------------------------------------------- helpers
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'hidden') el.hidden = !!v;
    else if (k === 'disabled') el.disabled = !!v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(9)) if (k != null && k !== false) el.append(k.nodeType ? k : String(k));
  return el;
}
const $ = (sel, root = document) => root.querySelector(sel);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => innerWidth < 960;
const wait = ms => new Promise(r => setTimeout(r, ms));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const words = s => (s.trim().match(/\S+/g) || []).length;

// numbers: the LAST number in the text (− and commas handled)
function parseNum(text) {
  const t = String(text).replace(/[−–—]/g, '-').replace(/,/g, '');
  const m = t.match(/-?\d+(?:\.\d+)?/g);
  return m ? Number(m[m.length - 1]) : null;
}
// candidate answers: numbers right after =, is, equals; else the last number
function numCandidates(text) {
  const t = String(text).replace(/[−–—]/g, '-').replace(/,/g, '');
  const out = [...t.matchAll(/(?:=|\bis\b|\bequals\b)\s*₹?\s*(-?\d+(?:\.\d+)?)/gi)].map(m => Number(m[1]));
  if (out.length) return out;
  const n = parseNum(t);
  return n == null ? [] : [n];
}
const isQuestion = t => /^\s*(why|how|what|when|where|which|who|explain|can|could|should|would|do|does|tell)\b/i.test(t) && !/(=|\bis\b|\bequals\b)\s*₹?\s*-?\d/i.test(t);

// ---------------------------------------------------------------- state
const S = {
  user: null, name: '', guest: false,
  books: { ...BOOKS }, order: ['sci', 'math'], ownRaw: [],
  bookId: 'sci', page: 0,
  sel: [], more: false, pointed: [], hintGone: false,
  hl: new Set(),          // "book:line"
  notes: new Map(),       // "book:line" -> {state, x, eg, showEg, msg}
  an: new Map(),          // "book:page" -> {state, data, msg}
  anOpen: !(innerWidth < 960 || innerHeight < 760),
  turns: true, chatBig: false,
  view: 'reader',
  flow: 0, expect: null, ctxLine: null, busy: false, liveTurns: [], ctl: null,
  sets: [], curSet: null, setMsg: '', setBusy: false,
  greeted: false, lastBookInChat: null,
};
const book = () => S.books[S.bookId];
const lineOf = (id, b = book()) => b.lines[id];
const R = {}; // element refs

// ---------------------------------------------------------------- boot
const root = document.getElementById('root');
let entered = false;
fb.onUser(async user => {
  if (!user) { entered = false; showLogin(); return; }
  if (entered && S.user?.uid === user.uid) return;
  entered = true;
  await enter(user);
});

// ---------------------------------------------------------------- login
function showLogin(mode = 'in') {
  resetState();
  let busy = false;
  const errs = {};
  const say = h('p', { class: 'err', role: 'alert', hidden: true });
  const fName = h('input', { class: 'input', id: 'name', autocomplete: 'nickname', maxlength: 40 });
  const fEmail = h('input', { class: 'input', id: 'email', type: 'email', autocomplete: 'email', maxlength: 120 });
  const fPass = h('input', { class: 'input', id: 'password', type: 'password', autocomplete: mode === 'up' ? 'new-password' : 'current-password', maxlength: 100 });
  const field = (label, input, key) => {
    errs[key] = h('p', { class: 'err', hidden: true, id: key + '-err' });
    input.setAttribute('aria-describedby', key + '-err');
    return h('div', { class: 'field' }, h('label', { for: input.id, text: label }), input, errs[key]);
  };
  const submit = h('button', { class: 'btn fill', type: 'submit', text: mode === 'up' ? 'Create account' : 'Log in' });
  const showErr = (key, msg) => { errs[key].textContent = msg; errs[key].hidden = !msg; };
  const fail = e => { say.textContent = fb.authMessage(e); say.hidden = false; busy = false; submit.disabled = false; gBtn.disabled = false; };

  const form = h('form', { class: 'block', novalidate: true, onsubmit: async e => {
    e.preventDefault();
    if (busy) return;
    say.hidden = true;
    let bad = null;
    const em = fEmail.value.trim(), pw = fPass.value, nm = fName.value.trim();
    showErr('name', ''); showErr('email', ''); showErr('password', '');
    if (mode === 'up' && !nm) { showErr('name', 'Tell us what to call you'); bad = bad || fName; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { showErr('email', 'Enter an email like name@school.in'); bad = bad || fEmail; }
    if (pw.length < 6) { showErr('password', 'Use at least 6 characters'); bad = bad || fPass; }
    if (bad) { bad.focus(); return; }
    busy = true; submit.disabled = true;
    try { mode === 'up' ? await fb.emailUp(nm, em, pw) : await fb.emailIn(em, pw); }
    catch (err) { fail(err); }
  } },
    h('p', { class: 'eyebrow', text: mode === 'up' ? 'Create account' : 'Log in' }),
    mode === 'up' ? field('Your name', fName, 'name') : null,
    field('Email', fEmail, 'email'),
    field('Password', fPass, 'password'),
    submit,
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'link', text: mode === 'up' ? 'Have an account? Log in' : 'New here? Create an account', onclick: () => showLogin(mode === 'up' ? 'in' : 'up') }),
      mode === 'in' ? h('button', { type: 'button', class: 'link mute', text: 'Forgot password', onclick: async () => {
        const em = fEmail.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { showErr('email', 'Type your email first, then press Forgot password'); fEmail.focus(); return; }
        try { await fb.resetPassword(em); say.textContent = 'If that email has an account, a reset link is on its way.'; say.hidden = false; say.className = 'status-line'; }
        catch (err) { fail(err); }
      } }) : null),
  );
  const gBtn = h('button', { class: 'btn', type: 'button', onclick: async () => {
    if (busy) return; busy = true; gBtn.disabled = true; say.hidden = true;
    try { await fb.google(); } catch (err) { fail(err); }
  } }, gIcon(), 'Continue with Google');
  const tryBtn = h('button', { class: 'link', type: 'button', text: 'Try it without an account', onclick: async () => {
    if (busy) return; busy = true; say.hidden = true;
    try { await fb.guest(); } catch (err) { fail(err); }
  } });

  root.replaceChildren(h('main', { class: 'login' }, h('div', { class: 'col' },
    h('p', { class: 'eyebrow', text: 'Margin · for Class 9' }),
    h('h1', { class: 'display', text: 'Your textbook, with a tutor in the margin.' }),
    h('p', { class: 'mute', text: 'Tap any line to have it explained. Work sums one step at a time. Ask for a quiz in your own words.' }),
    form,
    h('div', { class: 'or' }, h('span', { class: 'small', text: 'or' })),
    gBtn,
    say,
    tryBtn,
    h('ul', { class: 'feats' },
      h('li', {}, h('b', { text: 'Explain any line. ' }), 'Select a sentence in the book and the tutor says it another way, with an everyday example.'),
      h('li', {}, h('b', { text: 'Points at the book. ' }), 'The tutor turns pages and marks the exact lines its answer comes from.'),
      h('li', {}, h('b', { text: 'Practice on demand. ' }), 'Say “quiz me on this topic” and get a marked set from your own book.'),
      h('li', {}, h('b', { text: 'Bring your own book. ' }), 'Paste any chapter and every feature works on it.'),
    ),
    h('p', { class: 'small', text: 'Your highlights, sets and books are saved to your account. Only you can see them.' }),
  )));
  (mode === 'up' ? fName : fEmail).focus({ preventScroll: true });
}
function gIcon() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '18'); s.setAttribute('height', '18'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<path fill="currentColor" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4zM12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22zM6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9zM12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5L6.4 10C7.2 7.8 9.4 6 12 6z"/>';
  return s;
}

function resetState() {
  Object.assign(S, {
    user: null, name: '', guest: false, books: { ...BOOKS }, order: ['sci', 'math'], ownRaw: [],
    bookId: 'sci', page: 0, sel: [], more: false, pointed: [], hintGone: false,
    hl: new Set(), notes: new Map(), an: new Map(), turns: true, chatBig: false, view: 'reader',
    flow: S.flow + 1, expect: null, ctxLine: null, busy: false, liveTurns: [], sets: [], curSet: null, setMsg: '', setBusy: false,
    greeted: false, lastBookInChat: null,
  });
  S.ctl?.abort(); S.ctl = null;
}

// ---------------------------------------------------------------- enter
async function enter(user) {
  resetState();
  S.anOpen = !(innerWidth < 960 || innerHeight < 760);
  S.user = user;
  S.guest = user.isAnonymous;
  S.name = (user.displayName || '').split(' ')[0] || (user.email ? nameFromEmail(user.email) : '');
  root.replaceChildren(h('p', { class: 'boot', text: 'MARGIN · OPENING YOUR BOOKS' }));
  const [profile, hls, sets, own] = await Promise.all([fb.loadProfile(), fb.loadHighlights(), fb.loadSets(), fb.loadOwnBooks()]);
  for (const b of own.sort((a, z) => (a.createdAt || 0) - (z.createdAt || 0))) addOwnBook(b);
  for (const x of hls) if (S.books[x.book]?.lines[x.line]) S.hl.add(`${x.book}:${x.line}`);
  S.sets = sets.filter(s => Array.isArray(s.questions) && s.questions.length).sort((a, z) => (z.createdAt || 0) - (a.createdAt || 0));
  S.curSet = S.sets[0]?.id || null;
  if (profile.lastBook && S.books[profile.lastBook]) {
    S.bookId = profile.lastBook;
    S.page = Math.min(Math.max(0, profile.lastPage | 0), book().pages.length - 1);
  }
  if (typeof profile.turnsPages === 'boolean') S.turns = profile.turnsPages;
  if (!S.guest) fb.saveProfile({ name: S.name || null, createdAt: profile.createdAt || Date.now() });
  buildApp();
  route();
}
function nameFromEmail(e) { const m = e.split('@')[0].match(/^[^._+\-\d]+/); return m ? cap(m[0].toLowerCase()) : ''; }
function addOwnBook(raw) {
  try {
    const b = bookFromText(raw);
    if (!b.pages.length) return null;
    S.books[raw.id] = b;
    if (!S.order.includes(raw.id)) S.order.push(raw.id);
    S.ownRaw = S.ownRaw.filter(x => x.id !== raw.id).concat(raw);
    return b;
  } catch (e) { console.warn('bad book', e); return null; }
}
let saveTimer = 0;
function savePlace() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fb.saveProfile({ lastBook: S.bookId, lastPage: S.page, turnsPages: S.turns }), 800);
}

// ---------------------------------------------------------------- shell
function buildApp() {
  R.tabs = {};
  const tab = (id, label) => (R.tabs[id] = h('button', { type: 'button', onclick: () => { location.hash = id; } }, label));
  R.setCount = h('span', { class: 'count', hidden: true });
  R.views = {
    reader: h('section', { class: 'view', id: 'v-reader', 'aria-label': 'Reader' }),
    assignments: h('section', { class: 'view', id: 'v-assignments', 'aria-label': 'Practice', hidden: true }),
    books: h('section', { class: 'view', id: 'v-books', 'aria-label': 'Your books', hidden: true }),
  };
  root.replaceChildren(h('div', { class: 'app' },
    h('header', { class: 'head' },
      h('span', { class: 'word', text: 'Margin' }),
      S.guest ? h('span', { class: 'tag', text: 'Guest' }) : null,
      h('span', { class: 'sp' }),
      h('span', { class: S.guest ? 'who guest' : 'who', text: S.guest ? 'Not saved to an account' : (S.user.email || S.name) }),
      h('button', { type: 'button', class: 'link', text: 'Log out', onclick: async () => { S.ctl?.abort(); await fb.logOut(); location.hash = ''; } }),
    ),
    h('main', { style: 'min-height:0;display:grid' }, R.views.reader, R.views.assignments, R.views.books),
    h('nav', { class: 'tabs', 'aria-label': 'Views' }, tab('reader', 'Reader'), tab('assignments', ['Practice', R.setCount]), tab('books', 'Your books')),
  ));
  buildReader();
  updateSetCount();
}
addEventListener('hashchange', () => S.user && route());
function route() {
  const v = ({ '#assignments': 'assignments', '#books': 'books' })[location.hash] || 'reader';
  S.view = v;
  for (const [k, el] of Object.entries(R.views)) el.hidden = k !== v;
  for (const [k, el] of Object.entries(R.tabs)) k === v ? el.setAttribute('aria-current', 'page') : el.removeAttribute('aria-current');
  if (v === 'assignments') renderAssignments();
  if (v === 'books') renderBooks();
  if (v === 'reader') { if (!S.greeted) greet(); ensureAnalysis(); }
}

// ---------------------------------------------------------------- reader
function buildReader() {
  R.an = h('section', { class: 'an block', 'aria-label': 'Analyzer' });
  R.page = h('div', { class: 'page', id: 'page' });
  R.act = h('div', { class: 'actbar', hidden: true });
  R.bar = h('div', { class: 'bar' });
  R.log = h('div', { class: 'log', role: 'log', 'aria-live': 'polite' });
  R.chips = h('div', { class: 'chips' });
  R.ctx = h('div', { class: 'ctx', hidden: true });
  R.input = h('input', { class: 'input', id: 'ask', placeholder: 'Ask about this page…', maxlength: 400, autocomplete: 'off', 'aria-label': 'Ask the tutor' });
  R.send = h('button', { class: 'btn fill', type: 'submit', text: 'Send' });
  R.size = h('button', { type: 'button', class: 'btn quiet sm only-narrow', id: 'chat-size', onclick: () => setChatBig(!S.chatBig) });
  R.turnsBtn = h('button', { type: 'button', class: 'btn quiet sm', onclick: () => { S.turns = !S.turns; renderChatHead(); savePlace(); } });
  R.status = h('span', { class: 'tag', text: 'Live AI' });
  R.desk = h('div', { class: 'desk' },
    h('section', { class: 'book block', 'aria-label': 'Book' }, R.bar, R.page, R.act),
    h('section', { class: 'chat block', 'aria-label': 'Tutor' },
      h('div', { class: 'chat-head' }, h('p', { class: 'eyebrow', text: 'Tutor' }), R.status, h('span', { class: 'sp' }), R.size, R.turnsBtn),
      R.log, R.chips, R.ctx,
      h('form', { class: 'ask', onsubmit: e => { e.preventDefault(); const t = R.input.value.trim(); if (!t || S.busy) return; R.input.value = ''; send(t); } }, R.input, R.send),
    ),
  );
  R.views.reader.replaceChildren(h('div', { class: 'reader' }, R.an, R.desk));

  // line selection: click, keys, drag
  let skipClick = false;
  R.page.addEventListener('mouseup', e => {
    const s = getSelection();
    if (!s || s.isCollapsed || !s.rangeCount || !R.page.contains(s.anchorNode)) return;
    const range = s.getRangeAt(0);
    const ids = [...R.page.querySelectorAll('.ln')].filter(el => {
      const nr = document.createRange(); nr.selectNodeContents(el);
      const x = range.cloneRange();
      if (x.compareBoundaryPoints(Range.START_TO_START, nr) < 0) x.setStart(nr.startContainer, nr.startOffset);
      if (x.compareBoundaryPoints(Range.END_TO_END, nr) > 0) x.setEnd(nr.endContainer, nr.endOffset);
      return !x.collapsed && x.toString().trim().length > 0 && range.intersectsNode(el);
    }).map(el => el.dataset.id);
    s.removeAllRanges();
    if (ids.length) { skipClick = true; setTimeout(() => (skipClick = false), 0); selectLines(ids, e.shiftKey || e.ctrlKey || e.metaKey || S.more); }
  });
  R.page.addEventListener('click', e => {
    if (skipClick) { skipClick = false; return; }
    const ln = e.target.closest('.ln');
    if (ln) toggleLine(ln.dataset.id, e.shiftKey || e.ctrlKey || e.metaKey || S.more);
  });
  R.page.addEventListener('keydown', e => {
    const ln = e.target.closest('.ln');
    if (ln && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleLine(ln.dataset.id, e.shiftKey || S.more); }
  });
  R.views.reader.addEventListener('keydown', e => {
    if (e.key === 'Escape' && S.sel.length) { const first = S.sel[0]; clearSel(); focusLine(first); }
  });
  R.log.addEventListener('scroll', () => { R.stick = R.log.scrollHeight - R.log.scrollTop - R.log.clientHeight < 80; });
  R.stick = true;
  R.chips.addEventListener('scroll', fadeChips);
  R.chips.addEventListener('wheel', e => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && R.chips.scrollWidth > R.chips.clientWidth) {
      const max = R.chips.scrollWidth - R.chips.clientWidth;
      if ((e.deltaY > 0 && R.chips.scrollLeft < max) || (e.deltaY < 0 && R.chips.scrollLeft > 0)) { e.preventDefault(); R.chips.scrollLeft += e.deltaY; }
    }
  }, { passive: false });
  addEventListener('resize', () => { fadeChips(); renderChatHead(); });

  renderBar(); renderPage(); renderChatHead(); renderChips(); renderAnalyzer();
}
function fadeChips() { R.chips?.classList.toggle('end', R.chips.scrollLeft + R.chips.clientWidth >= R.chips.scrollWidth - 4); }

function setChatBig(big) {
  if (S.chatBig === big) return;
  const keep = S.pointed[0] || S.sel[0];
  const atEnd = R.stick;
  S.chatBig = big;
  R.desk.classList.toggle('chatbig', big);
  renderChatHead();
  requestAnimationFrame(() => { if (keep) scrollToLine(keep, false); if (atEnd) R.log.scrollTop = R.log.scrollHeight; });
}
function renderChatHead() {
  R.size.textContent = S.chatBig ? 'Bigger book' : 'Bigger chat';
  R.size.setAttribute('aria-pressed', String(S.chatBig));
  R.turnsBtn.textContent = `Turns pages: ${S.turns ? 'on' : 'off'}`;
  R.turnsBtn.setAttribute('aria-pressed', String(S.turns));
}

function renderBar() {
  const b = book();
  R.prev = h('button', { type: 'button', 'aria-label': 'Previous page', text: '‹', disabled: S.page === 0, onclick: () => turnPage(S.page - 1) });
  R.next = h('button', { type: 'button', 'aria-label': 'Next page', text: '›', disabled: S.page >= b.pages.length - 1, onclick: () => turnPage(S.page + 1) });
  R.bar.replaceChildren(
    h('div', { class: 'switch', role: 'group', 'aria-label': 'Book' },
      S.order.map(id => h('button', { type: 'button', 'aria-pressed': String(id === S.bookId), title: S.books[id].title, onclick: () => switchBook(id) },
        S.books[id].own ? S.books[id].title.slice(0, 18) : S.books[id].subject))),
    h('span', { class: 'chap small', text: b.own ? 'Your book' : `${b.chapter} · ${b.title}` }),
    h('div', { class: 'pager' }, R.prev, h('span', { class: 'small', text: `P. ${S.page + 1} / ${b.pages.length}` }), R.next),
  );
  // keep the open book's button in view when the switch scrolls sideways
  const sw = R.bar.firstChild, on = sw.querySelector('[aria-pressed="true"]');
  requestAnimationFrame(() => { if (on && (on.offsetLeft + on.offsetWidth > sw.scrollLeft + sw.clientWidth || on.offsetLeft < sw.scrollLeft)) sw.scrollLeft = on.offsetLeft - 8; });
}

function turnPage(i) {
  const b = book();
  if (i < 0 || i >= b.pages.length || i === S.page) return;
  S.page = i; S.sel = []; S.more = false; S.pointed = [];
  renderBar(); renderPage(); R.page.scrollTop = 0; renderChips(); renderAnalyzer(); ensureAnalysis(); savePlace();
}
function switchBook(id, quiet) {
  if (id === S.bookId || !S.books[id]) return;
  S.bookId = id; S.page = 0; S.sel = []; S.more = false; S.pointed = []; S.expect = null; S.liveTurns = [];
  detachCtx();
  renderBar(); renderPage(); R.page.scrollTop = 0; renderChips(); renderAnalyzer(); ensureAnalysis(); savePlace();
  if (!quiet) divider();
}
function divider() {
  if (S.lastBookInChat === S.bookId) return;
  S.lastBookInChat = S.bookId;
  const b = book();
  post(h('div', { class: 'msg div', text: `Now reading ${b.subject} · ${b.own ? b.title : b.chapter}`.toUpperCase() }));
}

function renderPage() {
  const b = book(), p = b.pages[S.page];
  const kids = [];
  if (!S.hintGone) kids.push(R.hint = h('p', { class: 'hint', text: 'TAP A LINE TO SELECT IT. DRAG ACROSS LINES TO SELECT SEVERAL.' }));
  kids.push(h('p', { class: 'eyebrow', text: `${b.own ? b.title : b.chapter + ' · ' + b.title} · Page ${S.page + 1} of ${b.pages.length}` }));
  kids.push(h('h2', { text: b.own ? p.title : `${p.sec} ${p.title}` }));
  const ln = id => h('span', { class: 'ln', 'data-id': id, role: 'button', tabindex: '0', 'aria-pressed': 'false' }, lineText(b, id));
  const withNotes = (el, ids) => [el, ...ids.map(noteEl).filter(Boolean)];
  for (const blk of p.blocks) {
    if (blk.k === 'h') kids.push(h('h3', { text: blk.t }));
    else if (blk.k === 'p') kids.push(...withNotes(h('p', {}, blk.ids.flatMap((id, i) => i ? [' ', ln(id)] : [ln(id)])), blk.ids));
    else if (blk.k === 'ex') kids.push(h('div', { class: 'ex' },
      h('p', { class: 'eyebrow', text: blk.label }),
      ...withNotes(h('p', {}, blk.q.flatMap((id, i) => i ? [' ', ln(id)] : [ln(id)])), blk.q),
      h('p', { class: 'eyebrow', text: 'Solution', style: 'margin-top:10px' }),
      ...blk.sol.flatMap(id => withNotes(h('div', { class: 'solrow' }, ln(id)), [id])),
    ));
    else if (blk.k === 'exr') kids.push(h('div', { class: 'ex' },
      h('p', { class: 'eyebrow', text: blk.label }),
      h('ol', {}, blk.ids.map(id => h('li', {}, ln(id), noteEl(id)))),
    ));
  }
  R.page.replaceChildren(...kids);
  paintLines();
  renderAct();
}
// keep short equations together on the page
const lineText = (b, id) => b.isMaths ? b.lines[id].t.replace(/ = /g, ' = ') : b.lines[id].t;

function paintLines() {
  const b = S.bookId;
  for (const el of R.page.querySelectorAll('.ln')) {
    const id = el.dataset.id;
    const sel = S.sel.includes(id);
    el.classList.toggle('sel', sel);
    el.classList.toggle('hl', S.hl.has(`${b}:${id}`));
    el.classList.toggle('pt', S.pointed.includes(id));
    el.setAttribute('aria-pressed', String(sel));
  }
}
const focusLine = id => R.page.querySelector(`.ln[data-id="${id}"]`)?.focus({ preventScroll: true });

function toggleLine(id, add) {
  S.pointed = [];
  if (add) S.sel = S.sel.includes(id) ? S.sel.filter(x => x !== id) : [...S.sel, id];
  else S.sel = S.sel.length === 1 && S.sel[0] === id ? [] : [id];
  afterSelect();
  // the action bar takes room from the page; on a phone that can hide the line just tapped
  if (S.sel.includes(id)) requestAnimationFrame(() => {
    const el = R.page.querySelector(`.ln[data-id="${id}"]`);
    const pr = R.page.getBoundingClientRect(), er = el?.getBoundingClientRect();
    if (er && (er.bottom > pr.bottom || er.top < pr.top)) scrollToLine(id, true);
  });
}
function selectLines(ids, add) {
  S.pointed = [];
  S.sel = add ? [...new Set([...S.sel, ...ids])] : ids;
  afterSelect();
}
function afterSelect() {
  const order = [...R.page.querySelectorAll('.ln')].map(el => el.dataset.id);
  S.sel.sort((a, z) => order.indexOf(a) - order.indexOf(z));
  if (S.sel.length && !S.hintGone) { S.hintGone = true; if (R.hint) R.hint.style.visibility = 'hidden'; }
  if (S.sel.length) setChatBig(false);
  paintLines(); renderAct();
}
function clearSel() { S.sel = []; S.more = false; paintLines(); renderAct(); }

function renderAct() {
  const b = book();
  if (!S.sel.length) { R.act.hidden = true; R.act.replaceChildren(); return; }
  R.act.hidden = false;
  const first = lineOf(S.sel[0]);
  const allHl = S.sel.every(id => S.hl.has(`${S.bookId}:${id}`));
  const back = () => { const f = S.sel[0]; return () => focusLine(f); };
  const btn = (label, fn, cls = 'btn sm') => h('button', { type: 'button', class: cls, text: label, onclick: fn });
  const items = [h('span', { class: 'small', text: `${plural(S.sel.length, 'line')} selected` })];
  if (first.q && b.isMaths) items.push(btn('Solve step by step', () => { const id = S.sel[0]; clearSel(); solve(id); toChat(); }, 'btn fill sm'), btn('Hint', () => { const id = S.sel[0]; clearSel(); solve(id, true); toChat(); }), btn('Check my working', () => { const id = S.sel[0]; clearSel(); setChatBig(true); student('', [id]); workPad(id); }));
  else if (first.q) items.push(btn('Help me answer', () => { const id = S.sel[0]; clearSel(); helpAnswer(id); toChat(); }, 'btn fill sm'));
  else if (first.ex) items.push(btn('Walk through this example', () => { const ex = first.ex; clearSel(); walk(ex); toChat(); }, 'btn fill sm'), btn(b.isMaths ? 'Explain in chat' : 'Explain', () => b.isMaths ? (explainInChat([...S.sel]), clearSel(), toChat()) : explainInline()));
  else if (b.isMaths) items.push(btn('Explain in chat', () => { explainInChat([...S.sel]); clearSel(); toChat(); }, 'btn fill sm'));
  else items.push(btn('Explain', explainInline, 'btn fill sm'));
  items.push(btn(allHl ? 'Unhighlight' : 'Highlight', () => { const f = back(); toggleHighlight(allHl); f(); }));
  if (!first.q) items.push(btn('Ask about it', () => { attachCtx(S.sel[0]); clearSel(); R.input.focus(); }));
  items.push(h('button', { type: 'button', class: 'btn quiet sm', 'aria-pressed': String(S.more), text: 'Select more', onclick: () => { S.more = !S.more; renderAct(); } }));
  items.push(btn('Clear', () => { const f = back(); clearSel(); f(); }, 'btn quiet sm'));
  R.act.replaceChildren(...items);
}
let lastPointer = 'mouse';
addEventListener('pointerdown', e => { lastPointer = e.pointerType; }, true);
const toChat = () => { setChatBig(true); (lastPointer === 'touch' ? R.log : R.input).focus({ preventScroll: true }); };

function toggleHighlight(off) {
  for (const id of S.sel) {
    const k = `${S.bookId}:${id}`;
    if (off) { S.hl.delete(k); fb.dropHighlight(S.bookId, id); }
    else if (!S.hl.has(k)) { S.hl.add(k); fb.saveHighlight(S.bookId, id); }
  }
  S.sel = []; S.more = false;
  paintLines(); renderAct(); renderAnalyzer(); renderChips();
}

// ---- explain (notes under the line)
function noteEl(id) {
  const n = S.notes.get(`${S.bookId}:${id}`);
  if (!n) return null;
  const b = book();
  const close = () => { S.notes.delete(`${S.bookId}:${id}`); renderPage(); focusLine(id); };
  if (n.state === 'loading') return h('div', { class: 'note', 'data-note': id }, h('p', { class: 'eyebrow dots', text: 'Tutor · thinking' }));
  if (n.state === 'err') return h('div', { class: 'note', 'data-note': id },
    h('p', { class: 'eyebrow', text: 'Tutor · about this line' }), h('p', { text: n.msg }),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn sm', text: 'Try again', onclick: () => { S.notes.delete(`${S.bookId}:${id}`); explainLines([id]); } }), h('button', { type: 'button', class: 'btn quiet sm', text: 'Close', onclick: close })));
  return h('div', { class: 'note', 'data-note': id },
    h('p', { class: 'eyebrow', text: 'Tutor · about this line' }),
    h('p', { class: 'quote', text: b.lines[id].t }),
    h('p', { text: n.x }),
    n.showEg && n.eg ? [h('p', { class: 'eyebrow', text: 'For example' }), h('p', { text: n.eg })] : null,
    h('div', { class: 'row' },
      !n.showEg && n.eg ? h('button', { type: 'button', class: 'btn sm', text: 'Give an example', onclick: () => { n.showEg = true; renderPage(); $(`[data-note="${id}"] .eyebrow`, R.page); } }) : null,
      h('button', { type: 'button', class: 'btn sm', text: 'Ask a follow-up', onclick: () => { attachCtx(id); R.input.focus(); } }),
      h('button', { type: 'button', class: 'btn quiet sm', text: 'Close', onclick: close })));
}
function explainInline() {
  const ids = S.sel.slice(0, 4);
  const first = S.sel[0];
  clearSel();
  explainLines(ids);
  focusLine(first);
}
async function explainLines(ids) {
  const b = book(), bookId = S.bookId, page = S.page;
  const todo = ids.filter(id => !S.notes.has(`${bookId}:${id}`));
  for (const id of todo) S.notes.set(`${bookId}:${id}`, { state: 'loading' });
  renderPage();
  const firstNote = R.page.querySelector(`[data-note="${ids[0]}"]`);
  firstNote?.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
  if (!todo.length) return;
  try {
    const r = await askJson('explain', { text: bookText(b, page), page, lines: todo.map(id => ({ id, t: b.lines[id].t })) });
    const notes = Array.isArray(r.notes) ? r.notes : [];
    todo.forEach((id, i) => {
      const n = notes.find(x => x.id === id) || notes[i];
      S.notes.set(`${bookId}:${id}`, n?.x ? { state: 'ok', x: String(n.x), eg: n.eg ? String(n.eg) : '' } : { state: 'err', msg: 'The tutor did not explain this one. Try again.' });
    });
  } catch (e) {
    for (const id of todo) S.notes.set(`${bookId}:${id}`, { state: 'err', msg: errText(e) || 'Stopped.' });
  }
  if (S.bookId === bookId) { renderPage(); R.page.querySelector(`[data-note="${ids[0]}"]`)?.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); }
}

// ---- pointing
function go(bookId, page, ids, label, force) {
  const b = S.books[bookId];
  if (!b) return;
  ids = (ids || []).filter(id => b.lines[id]);
  const moving = bookId !== S.bookId || page !== S.page;
  if (moving && !S.turns && !force) {
    post(h('div', { class: 'msg move' }, `↳ ${label || 'The book says it'} · ${b.subject} · page ${page + 1} `,
      h('button', { type: 'button', class: 'btn quiet sm', style: 'margin-left:6px', text: `Open page ${page + 1}`, onclick: () => go(bookId, page, ids, label, true) })));
    return;
  }
  if (bookId !== S.bookId) switchBook(bookId);
  if (page !== S.page) { S.page = page; S.sel = []; S.more = false; renderBar(); renderPage(); renderChips(); renderAnalyzer(); ensureAnalysis(); savePlace(); }
  S.pointed = ids; S.sel = []; S.more = false;
  paintLines(); renderAct();
  if (ids[0]) scrollToLine(ids[0], true);
  if (moving) post(h('div', { class: 'msg move', text: `↳ Opened ${b.subject} · page ${page + 1}${label ? ' · ' + label : ''}` }));
}
function scrollToLine(id, smooth) {
  const el = R.page.querySelector(`.ln[data-id="${id}"]`);
  if (!el) return;
  const pr = R.page.getBoundingClientRect(), er = el.getBoundingClientRect();
  const frac = R.page.clientHeight < 260 ? 0.12 : 0.33;
  const top = R.page.scrollTop + er.top - pr.top - R.page.clientHeight * frac;
  R.page.scrollTo({ top: Math.max(0, top), behavior: smooth && !reduced() ? 'smooth' : 'auto' });
}
const pageOfLine = (id, b = book()) => b.lines[id]?.page ?? S.page;
function pointAt(ids, label) {
  const b = book();
  ids = (ids || []).filter(id => b.lines[id]);
  if (!ids.length) return;
  const pg = pageOfLine(ids[0]);
  go(S.bookId, pg, ids.filter(id => pageOfLine(id) === pg), label);
}

// ---------------------------------------------------------------- analyzer
const anKey = () => `${S.bookId}:${S.page}`;
const anStoreKey = k => `margin.an.v1.${k}`;
function ensureAnalysis(force) {
  if (!R.an || S.view !== 'reader') return;
  const k = anKey();
  const cur = S.an.get(k);
  if (!force && cur && cur.state !== 'err') return;
  if (!force && !book().own) {
    try { const c = JSON.parse(localStorage.getItem(anStoreKey(k)) || 'null'); if (c?.summary) { S.an.set(k, { state: 'ok', data: c }); renderAnalyzer(); return; } } catch {}
  }
  const b = book(), page = S.page;
  S.an.set(k, { state: 'loading' });
  renderAnalyzer();
  askJson('analyze', { text: bookText(b, page, 0), page }).then(d => {
    const ok = d && typeof d.summary === 'string';
    const onPage = id => b.lines[id] && b.lines[id].page === page;
    const data = ok ? {
      summary: d.summary.slice(0, 220),
      ideas: (d.ideas || []).filter(x => x && x.t).slice(0, 3).map(x => ({ t: String(x.t), line: onPage(x.line) ? x.line : null })),
      terms: (d.terms || []).filter(x => x && x.term && x.def).slice(0, 4).map(x => ({ term: String(x.term), def: String(x.def), line: b.lines[x.line] ? x.line : null })),
      predict: (d.predict || []).filter(x => x && x.q && x.model).slice(0, 2).map(x => ({ q: String(x.q), marks: [2, 3, 5].includes(+x.marks) ? +x.marks : 2, model: String(x.model), line: b.lines[x.line] ? x.line : null })),
    } : null;
    S.an.set(k, data ? { state: 'ok', data } : { state: 'err', msg: 'The analyzer got muddled. Try again.' });
    if (data && !b.own) try { localStorage.setItem(anStoreKey(k), JSON.stringify(data)); } catch {}
    if (anKey() === k) renderAnalyzer();
    S.onAnalysis?.(k);
  }).catch(e => {
    S.an.set(k, { state: 'err', msg: errText(e) });
    if (anKey() === k) renderAnalyzer();
    S.onAnalysis?.(k);
  });
}
function renderAnalyzer() {
  if (!R.an) return;
  const a = S.an.get(anKey());
  const d = a?.state === 'ok' ? a.data : null;
  const toggle = h('button', { type: 'button', class: 'btn quiet sm', 'aria-expanded': String(S.anOpen), 'aria-controls': S.anOpen ? 'an-body' : null, text: S.anOpen ? 'Close' : 'Open',
    onclick: () => { S.anOpen = !S.anOpen; renderAnalyzer(); } });
  const sum = a?.state === 'loading' ? h('span', { class: 'an-sum mute dots', text: 'Reading this page' })
    : a?.state === 'err' ? h('span', { class: 'an-sum mute' }, a.msg + ' ', h('button', { type: 'button', class: 'link', text: 'Try again', onclick: () => ensureAnalysis(true) }))
    : h('span', { class: 'an-sum', text: d ? d.summary : '' });
  const top = h('div', { class: 'an-top' }, h('p', { class: 'eyebrow', text: 'Analyzer' }), sum,
    d ? h('span', { class: 'small meta', text: `${d.ideas.length} ideas · ${d.predict.length} likely questions` }) : null, toggle);
  const hls = [...S.hl].filter(k => k.startsWith(S.bookId + ':')).map(k => k.split(':')[1]).filter(id => book().lines[id]);
  if (!S.anOpen || (!d && !hls.length)) { R.an.replaceChildren(top); return; }
  const cols = [];
  if (d) {
    cols.push(h('div', { class: 'an-col' }, h('p', { class: 'eyebrow', text: 'Key ideas' }),
      d.ideas.map(x => h('button', { type: 'button', class: 'link', text: x.t, disabled: !x.line, onclick: () => pointAt([x.line], 'Key idea') }))));
    R.anSay = R.anSay || h('p', { class: 'sr', role: 'status' });
    const def = h('p', { class: 'an-def' });
    const termBtns = d.terms.map(t => h('button', { type: 'button', 'aria-pressed': 'false', text: t.term, onclick: e => {
      const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
      termBtns.forEach(b => b.setAttribute('aria-pressed', 'false'));
      e.currentTarget.setAttribute('aria-pressed', String(on));
      def.textContent = on ? `${cap(t.term)}: ${t.def}` : '';
      R.anSay.textContent = def.textContent;
      if (on && t.line) pointAt([t.line], 'Where the book says it');
    } }));
    cols.push(h('div', { class: 'an-col' }, h('p', { class: 'eyebrow', text: 'Words to know' }), h('div', { class: 'terms' }, termBtns), def, R.anSay));
    cols.push(h('div', { class: 'an-col' }, h('p', { class: 'eyebrow', text: 'Likely exam questions' }),
      d.predict.map(p => h('div', { class: 'an-pred' }, h('span', { text: p.q }),
        h('div', { class: 'row' }, h('span', { class: 'tag', text: `${p.marks} marks` }), h('button', { type: 'button', class: 'btn sm', text: 'Try it', onclick: () => { likely(p); toChat(); } })))),
      h('p', { class: 'small', text: 'Likely, not guaranteed' })));
  }
  if (hls.length) cols.push(h('div', { class: 'an-col' }, h('p', { class: 'eyebrow', text: 'Your highlights' }),
    hls.map(id => h('button', { type: 'button', class: 'link hl-link', text: book().lines[id].t, onclick: () => { pointAt([id], 'Your highlight'); focusLine(id); } }))));
  R.an.replaceChildren(top, h('div', { class: 'an-body', id: 'an-body' }, cols));
}
function analysisNow() {
  // resolves with the open page's analysis (or null), running it if needed
  const k = anKey();
  const a = S.an.get(k);
  if (a?.state === 'ok') return Promise.resolve(a.data);
  return new Promise(res => {
    const prev = S.onAnalysis;
    S.onAnalysis = kk => { if (kk === k) { S.onAnalysis = prev; const x = S.an.get(k); res(x?.state === 'ok' ? x.data : null); } else prev?.(kk); };
    if (!a || a.state === 'err') ensureAnalysis(true);
  });
}

// ---------------------------------------------------------------- chat
function post(el) {
  R.log.append(el);
  if (R.stick) R.log.scrollTop = R.log.scrollHeight;
  return el;
}
function tutor(...kids) { return post(h('div', { class: 'msg t' }, ...kids)); }
function student(text, quoteIds) {
  const b = book();
  return post(h('div', { class: 'msg u' }, quoteIds?.length ? quoteIds.map(id => h('span', { class: 'quote', text: `“${b.lines[id].t}”` })) : null, text ? h('span', { text }) : null));
}
function thinking() { return post(h('div', { class: 'msg t' }, h('span', { class: 'small dots', text: 'Thinking' }))); }
function fill(el, ...kids) { el.replaceChildren(...kids); if (R.stick) R.log.scrollTop = R.log.scrollHeight; return el; }
const p = (text, cls) => h('p', { style: 'margin:0', class: cls, text });

// buttons that belong to one flow go dead when a newer flow starts
function newFlow() {
  S.flow++;
  for (const b of R.log.querySelectorAll('button.flowbtn:not(:disabled)')) b.disabled = true;
  return S.flow;
}
function fbtn(label, fn, cls = 'btn sm') {
  const flow = S.flow;
  const b = h('button', { type: 'button', class: cls + ' flowbtn', text: label, onclick: () => { if (flow !== S.flow) return; b.disabled = true; fn(); } });
  return b;
}
const lbtn = (label, fn, cls = 'btn sm') => h('button', { type: 'button', class: cls, text: label, onclick: fn }); // lasting buttons

function greet() {
  S.greeted = true;
  S.lastBookInChat = S.bookId;
  tutor(p(`${S.name ? `Hi ${S.name}. ` : ''}I'm reading this page with you. Tap any line in the book and I'll explain it, or ask me anything about it. The buttons below are a good place to start.`));
}
function chipList() {
  const b = book();
  const list = ['Teach me this page', b.isMaths ? 'Show a worked example' : 'Show a book example', b.isMaths ? 'Give me questions in maths' : 'Quiz me on this topic', 'Likely exam questions'];
  if (b.isMaths) list.splice(1, 0, 'Check my working');
  if ([...S.hl].some(k => k.startsWith(S.bookId + ':'))) list.push('Quiz me on my highlights');
  return list;
}
function renderChips() {
  R.chips.replaceChildren(...chipList().map(c => h('button', { type: 'button', text: c, onclick: () => send(c), onfocus: e => e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' }) })));
  requestAnimationFrame(fadeChips);
}
function attachCtx(id) {
  S.ctxLine = { bookId: S.bookId, id };
  S.expect = null;
  R.ctx.hidden = false;
  R.ctx.replaceChildren(h('span', { class: 'small', text: 'About:' }), h('span', { class: 'quote', text: book().lines[id].t }),
    h('button', { type: 'button', 'aria-label': 'Detach this line', text: '✕', onclick: () => { detachCtx(); R.input.focus(); } }));
}
function detachCtx() { S.ctxLine = null; if (R.ctx) { R.ctx.hidden = true; R.ctx.replaceChildren(); } }
function setBusy(on) {
  S.busy = on;
  const hadFocus = document.activeElement === R.send;
  R.send.disabled = on;
  if (on && hadFocus) R.input.focus();
}

// Every typed message and chip goes through here.
async function send(text) {
  if (S.busy) { tutor(p('One answer at a time. Ask again when this one finishes.')); return; }
  const ctx = S.ctxLine && S.ctxLine.bookId === S.bookId ? S.ctxLine.id : null;
  detachCtx();
  setChatBig(true);

  // 0. the student wants their own working checked
  if (/^\s*(?:please\s+)?check my (?:working|work|steps|maths?)\s*[.?!]*\s*$/i.test(text)) { student(text); return workPad(ctx); }

  // 1. a check is waiting for an answer
  if (S.expect && !ctx && handleAnswer(text)) return;

  const ask = /^\s*(can|could|will|would)\s+(you|i)\b/i.test(text) || /\b(quiz|test|give|set)\s+me\b/i.test(text) || /^\s*\d+\s+(questions|sums|problems)/i.test(text);
  const contentQ = /^\s*(how|why|what|which|when|where|who|is|are|does|do|can|could|should)\b/i.test(text) && !ask;
  // 2. likely exam questions (exactly)
  if (/^\s*(?:show me\s+|what are\s+)?(?:the\s+)?likely\s+(?:exam\s+)?questions?\s*[.?!]*\s*$/i.test(text)) { student(text); return predictions(); }
  // 3. practice set
  if (!contentQ && /\b(quiz|test)\b|\bquestions?\b(?!\s+about)|\bpracti[cs]e\b|\b(?:sums|problems|exercises)\b|\brevis(e|ion)\b/i.test(text)) { student(text); return setFromChat(text); }
  // 4. teach
  if (/\bteach\b|step by step|walk me through|explain (this|the) page|from the start/i.test(text) && !ctx) { student(text); return teach(); }
  // 5. book example
  if (/^\s*show (?:me )?(?:a |the )?(?:book |worked )?example\s*[.?!]*\s*$/i.test(text)) { student(text); return showExample(); }
  // 6. everything else goes to the live tutor
  student(text, ctx ? [ctx] : null);
  return live(text, ctx);
}

function handleAnswer(text) {
  const x = S.expect;
  if (x.type === 'open') {
    if (/model answer|show (me )?the answer|see the answer/i.test(text)) { student(text); showModel(x.pred); return true; }
    if (isQuestion(text) || /\?\s*$/.test(text)) return false;
    if (words(text) >= 3) { student(text); S.expect = null; markLikely(x.pred, text); return true; }
  }
  if (x.type === 'choice') {
    if (isQuestion(text)) return false;
    const t = text.trim().toLowerCase().replace(/[.)]$/, '');
    let i = x.options.findIndex(o => o.toLowerCase() === t);
    if (i < 0 && /^[a-d]$/.test(t)) i = t.charCodeAt(0) - 97;
    if (i >= 0 && i < x.options.length) { student(text); x.pick(i); return true; }
    if (numCandidates(text).length === 0) { student(text); tutor(p('Pick one of the options above.')); return true; }
    return false;
  }
  if (x.type === 'num') {
    if (isQuestion(text)) return false;
    const c = numCandidates(text);
    if (x.solve && words(text) > 4 && !c.length) return false;
    if (/[a-z]\s*[+\-−×*/]|\d\s*[a-z]\s*[+=\-−]|[+\-−]\s*\d+\s*[a-z]/i.test(text) && !/^\s*[a-z]\s*=\s*-?\d+(\.\d+)?\s*$/i.test(text) && !/\b[a-z]\s*=\s*-?\d+(\.\d+)?\s*$/i.test(text)) {
      student(text); tutor(p('That is the equation. Now solve it: what number do you get?')); return true;
    }
    if (!c.length) { student(text); tutor(p('Type a number and I’ll check it.')); return true; }
    student(text);
    const right = c.some(n => Math.abs(n - x.answer) < 1e-6);
    x.done(right);
    return true;
  }
  return false;
}

// ---- live answers (streamed)
const stripShow = t => t.replace(/\n?\s*SHOW:[^\n]*$/i, '');
async function live(question, lineId, opts = {}) {
  const b = book(), page = S.page;
  const body = h('span', { class: 'mute dots', text: 'Thinking' });
  const stop = h('button', { type: 'button', class: 'link', text: 'Stop', onclick: () => S.ctl?.abort() });
  const msg = tutor(h('div', { class: 'row' }, h('span', { class: 'tag', text: 'Live AI' }), stop), body);
  const ctl = new AbortController();
  S.ctl = ctl;
  setBusy(true);
  let text = '';
  const turns = S.liveTurns.slice(-6);
  try {
    text = await askStream({
      text: bookText(b, page), page, prefix: b.id === 'math' ? 'm' : b.id === 'sci' ? 's' : 'u',
      history: turns, question, line: lineId ? { id: lineId, t: b.lines[lineId].t } : null,
    }, t => { body.className = ''; body.textContent = stripShow(t); if (R.stick) R.log.scrollTop = R.log.scrollHeight; }, ctl.signal);
    const final = stripShow(text).trim();
    body.className = ''; body.textContent = final || 'I did not get an answer back. Try asking again.';
    const m = text.match(/SHOW:\s*([a-z0-9,\s]+)\s*$/i);
    const ids = m ? m[1].split(/[\s,]+/).filter(id => b.lines[id]).slice(0, 2) : [];
    S.liveTurns.push({ role: 'user', content: lineId ? `About this line [${lineId}]: "${b.lines[lineId].t}"\n\n${question}` : question }, { role: 'assistant', content: final });
    S.liveTurns = S.liveTurns.slice(-12);
    if (ids.length && S.bookId === b.id) pointAt(ids, 'Where the book says it');
    opts.after?.(msg);
  } catch (e) {
    if (e.name === 'AbortError') { if (!stripShow(text).trim()) msg.remove(); else body.textContent = stripShow(text).trim(); }
    else { body.className = ''; body.textContent = (stripShow(text).trim() ? stripShow(text).trim() + '\n\n' : '') + errText(e); }
  } finally {
    const f = document.activeElement === stop;
    stop.remove();
    if (S.ctl === ctl) S.ctl = null;
    setBusy(false);
    if (f) R.input.focus();
  }
}

// ---- flows
async function teach(pageIdx = S.page) {
  const flow = newFlow();
  S.expect = null;
  const b = book();
  const wait1 = thinking();
  setBusy(true);
  let d;
  try { d = await askJson('teach', { text: bookText(b, pageIdx), page: pageIdx }); }
  catch (e) { fill(wait1, p(errText(e))); setBusy(false); return; }
  setBusy(false);
  if (flow !== S.flow || S.bookId !== b.id) { wait1.remove(); return; }
  const onPage = id => b.lines[id]?.page === pageIdx;
  const steps = (d.steps || []).filter(s => s && s.say).slice(0, 6).map(s => ({ say: String(s.say), point: (s.point || []).filter(onPage).slice(0, 2) }));
  if (!steps.length) { fill(wait1, p('The tutor got muddled planning this page. Try again.')); return; }
  const pg = b.pages[pageIdx];
  const nm = b.own ? pg.title : pg.sec + ' ' + pg.title;
  fill(wait1, p(`Let's go through ${nm}${/[.?!]$/.test(nm) ? '' : '.'} ${steps.length} short steps.`));
  const show = i => {
    if (flow !== S.flow) return;
    const s = steps[i];
    if (s.point.length) go(b.id, pageIdx, s.point);
    else if (S.page !== pageIdx) go(b.id, pageIdx, []);
    const last = i === steps.length - 1;
    tutor(p(`Part ${i + 1} of ${steps.length}`, 'eyebrow'), p(s.say), !last ? h('div', { class: 'row' }, fbtn('Next', () => show(i + 1), 'btn fill sm')) : null);
    if (last) askCheck(d.check, flow);
  };
  show(0);
}
function askCheck(c, flow) {
  const after = () => tutor(p('Want to practise this?'), h('div', { class: 'row' }, lbtn(book().isMaths ? 'Give me questions in maths' : 'Quiz me on this topic', () => send(book().isMaths ? 'Give me questions on this page' : 'Quiz me on this topic'))));
  if (c && c.type === 'num' && Number.isFinite(+c.answer)) {
    tutor(p(String(c.ask)), p('Type your answer below.', 'mute'));
    S.expect = { type: 'num', answer: +c.answer, done: right => { S.expect = null; tutor(p(right ? String(c.ok || 'Yes, that is right.') : String(c.no || `Not quite. The answer is ${c.answer}.`))); after(); } };
    return;
  }
  if (!c || !Array.isArray(c.options) || c.options.length < 2 || !(+c.answer >= 0 && +c.answer < c.options.length)) { after(); return; }
  const opts = c.options.map(String);
  let btns;
  const pick = i => {
    if (flow !== S.flow) return;
    btns.forEach(b => (b.disabled = true));
    S.expect = null;
    tutor(p(i === +c.answer ? String(c.ok || 'Yes, that is right.') : `${String(c.no || 'Not quite.')}${/answer is/i.test(c.no || '') ? '' : ` The answer is “${opts[+c.answer]}”.`}`));
    after();
  };
  btns = opts.map((o, i) => fbtn(`${'abcd'[i] || i + 1}) ${o}`, () => pick(i), 'btn quiet sm'));
  tutor(p(String(c.ask)), h('div', { class: 'row' }, btns));
  S.expect = { type: 'choice', options: opts, pick: i => pick(i) };
}

function showExample() {
  const b = book();
  const order = [S.page, ...b.pages.map((_, i) => i).filter(i => i !== S.page).sort((a, z) => Math.abs(a - S.page) - Math.abs(z - S.page))];
  for (const i of order) {
    const ex = b.pages[i].blocks.find(x => x.k === 'ex');
    if (ex) {
      newFlow();
      go(b.id, i, ex.q, ex.label);
      tutor(p('Here’s how the book does it.'), h('div', { class: 'row' }, fbtn('Walk through this example', () => walk(ex.label), 'btn fill sm')));
      return;
    }
  }
  tutor(p('This book has no worked examples. Tap a line and I’ll explain it, or ask me for one.'));
}

async function walk(label) {
  const b = book();
  let ex = null, pg = 0;
  b.pages.forEach((pp, i) => pp.blocks.forEach(x => { if (x.k === 'ex' && x.label === label) { ex = x; pg = i; } }));
  if (!ex) return;
  const flow = newFlow();
  S.expect = null;
  go(b.id, pg, ex.q, label);
  const wait1 = thinking();
  setBusy(true);
  let notes = [];
  const ids = [...ex.q.slice(0, 1), ...ex.sol].slice(0, 6);
  try { notes = (await askJson('explain', { text: bookText(b, pg, 0), page: pg, lines: ids.map(id => ({ id, t: b.lines[id].t })) })).notes || []; }
  catch (e) { fill(wait1, p(errText(e))); setBusy(false); return; }
  setBusy(false);
  if (flow !== S.flow) { wait1.remove(); return; }
  const xOf = (id, i) => String((notes.find(n => n.id === id) || notes[i] || {}).x || '');
  fill(wait1, p('First, what is it asking?'), p(xOf(ids[0], 0)), h('div', { class: 'row' }, fbtn('Next', () => line(0), 'btn fill sm')));
  const sol = ids.slice(1);
  const line = i => {
    if (flow !== S.flow) return;
    const id = sol[i];
    go(b.id, pg, [id]);
    const last = i === sol.length - 1;
    tutor(p(`Line ${i + 1} of ${sol.length}`, 'eyebrow'), h('span', { class: 'quote', text: `“${b.lines[id].t}”` }), p(xOf(id, i + 1)),
      h('div', { class: 'row' }, last ? null : fbtn('Next', () => line(i + 1), 'btn fill sm')));
    if (last) tutor(p('That’s the whole method.'), h('div', { class: 'row' }, lbtn(b.isMaths ? 'Give me questions in maths' : 'Quiz me on this topic', () => send(b.isMaths ? 'Give me questions on this page' : 'Quiz me on this topic'))));
  };
}

async function solve(id, hintFirst) {
  const b = book(), pg = pageOfLine(id);
  const flow = newFlow();
  S.expect = null;
  go(b.id, pg, [id]);
  student('', [id]);
  const wait1 = thinking();
  setBusy(true);
  let d;
  try { d = await askJson('solve', { text: bookText(b, pg), page: pg, line: { id, t: b.lines[id].t } }); }
  catch (e) { fill(wait1, p(errText(e))); setBusy(false); return; }
  setBusy(false);
  if (flow !== S.flow) { wait1.remove(); return; }
  const steps = (d.steps || []).filter(s => s && s.d).slice(0, 6);
  if (!steps.length) { fill(wait1, p('The tutor got muddled with this one. Try again.')); return; }
  const num = d.num != null && Number.isFinite(+d.num) ? +d.num : null;
  const like = b.lines[d.like] && b.lines[d.like].ex ? b.lines[d.like].ex : null;
  let chain = 0, hintUsed = false, started = false;
  const gate = [];
  const killGate = () => gate.forEach(x => (x.disabled = true));
  const hint = () => { if (hintUsed) return; hintUsed = true; tutor(p('Hint', 'eyebrow'), p(String(d.hint || 'Look at what the question gives you, and what it asks for.'))); };
  const step = (i, c) => {
    if (flow !== S.flow || c !== chain) return;
    if (!started) { started = true; killGate(); }
    if (i === 0) go(b.id, pg, [id]);
    const last = i === steps.length - 1;
    const nb = last ? fbtn('Show the answer', () => answer(c), 'btn fill sm') : fbtn('Next step', () => step(i + 1, c), 'btn fill sm');
    gate.push(nb);
    tutor(p(`Step ${i + 1} of ${steps.length}`, 'eyebrow'), p(String(steps[i].d), 'step-d'), steps[i].w ? p(String(steps[i].w), 'mute') : null, h('div', { class: 'row' }, nb));
  };
  const answer = c => {
    if (flow !== S.flow || c !== chain) return;
    S.expect = null;
    tutor(p('Answer', 'eyebrow'), p(String(d.ans), 'big-ans'), h('div', { class: 'row' },
      like ? lbtn('Similar example', similar) : null,
      lbtn('Give me one like this', () => send(`Give me 3 questions like this on page ${pg + 1}`))));
  };
  const similar = () => {
    const ex = b.pages.flatMap((pp, i) => pp.blocks.filter(x => x.k === 'ex' && x.label === like).map(x => ({ x, i })))[0];
    if (!ex) return;
    go(b.id, ex.i, ex.x.q, like);
    tutor(p(`${like} uses the same method. Look at how it starts.`), h('div', { class: 'row' }, lbtn('Walk through this example', () => walk(like))));
  };
  const s1 = fbtn('Show step 1', () => step(0, chain), 'btn fill sm');
  const hb = fbtn('Hint', () => hint());
  gate.push(s1, hb);
  fill(wait1, p('Try the first move yourself. If you get stuck, take a hint or I’ll go one step at a time.'),
    p(num != null ? 'Type your answer below when you have it.' : 'Work it out, then show the steps to compare.', 'mute'),
    h('div', { class: 'row' }, s1, hb, lbtn('Check my working', () => workPad(id)), like ? lbtn('Similar example', similar) : null));
  if (hintFirst) { hb.disabled = true; hint(); }
  if (num != null) S.expect = { type: 'num', solve: true, answer: num, done: right => {
    if (right) {
      chain++; killGate(); S.expect = null;
      tutor(p(`Yes. ${d.ans}.`), h('div', { class: 'row' }, fbtn('Show the steps anyway', () => { started = true; step(0, chain); })));
    } else {
      tutor(p('Not yet. Take a hint, or go step by step.'), h('div', { class: 'row' }, started ? null : (() => { const b1 = fbtn('Show step 1', () => step(0, chain), 'btn sm'); gate.push(b1); return b1; })(), hintUsed ? null : fbtn('Hint', hint)));
    }
  } };
}

// ---- the student's own working, checked line by line in code (src/working.js). No AI unless they ask for more.
const MARKS = { start: ['Start', 'tag'], ok: ['✓ Right', 'tag fill'], wrong: ['✕ Slip', 'tag dash'], partial: ['Not all of it', 'tag dash'], carried: ['Carried on', 'tag'], unsure: ['Not checked', 'tag'], note: ['Words', 'tag'] };
function workPad(id) {
  const b = book(), given = id ? equationIn(b.lines[id].t) : '';
  const ta = h('textarea', { class: 'input mono', rows: 5, maxlength: 2000, autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Your working, one step on each line', placeholder: '2x + 3 = 11\n2x = 8\nx = 4', value: given ? given + '\n' : '' });
  const sum = h('p', { style: 'margin:0', role: 'status', hidden: true });
  const list = h('ol', { class: 'steps', hidden: true });
  const check = () => {
    const lines = checkWorking(ta.value), n = k => lines.filter(r => r.mark === k).length, slips = n('wrong') + n('partial'), good = n('ok') + n('carried');
    sum.hidden = false;
    list.hidden = !lines.length;
    sum.textContent = !lines.length ? 'Write your first line, then the next step under it.'
      : slips ? `${plural(slips, 'line')} to look at again.`
      : n('unsure') ? `${good ? 'The steps I could read are right. ' : ''}${plural(n('unsure'), 'line')} I could not check.`
      : good ? `Every step is right.${given ? '' : ' I can’t tell if your first line matches the question, so check that yourself.'}`
      : 'Now write the next step under it.';
    list.replaceChildren(...lines.map((r, i) => {
      const [label, cls] = MARKS[r.mark], bad = r.mark === 'wrong' || r.mark === 'partial';
      const fix = h('p', { class: 'mono step-d', style: 'margin:0', hidden: true, text: r.fix });
      return h('li', { class: bad ? 'bad' : null }, h('div', { class: 'row' }, h('span', { class: cls, text: label }), h('span', { class: 'mono', text: r.src })),
        r.msg ? p(r.msg, bad ? null : 'mute') : null, fix,
        bad ? h('div', { class: 'row' },
          r.fix ? h('button', { type: 'button', class: 'btn sm', text: 'Show the right line', onclick: e => { fix.hidden = false; e.currentTarget.remove(); } }) : null,
          lbtn('Explain with AI', () => explainSlip(lines[i - 1]?.src, r, id), 'btn quiet sm')) : null);
    }));
    R.log.scrollTop += sum.getBoundingClientRect().top - R.log.getBoundingClientRect().top - 12;   // start at the result, so the first slip is seen first
  };
  ta.oninput = () => { if (!sum.hidden) sum.textContent = 'You changed your working. Check it again.'; };
  ta.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); check(); } };
  post(h('div', { class: 'msg t pad' }, p('Your working', 'eyebrow'),
    p(given ? 'I’ve put the equation on the first line. Write each step on a new line under it.' : 'Put the equation on the first line, then each step on a new line. Leave an empty line before a new question.', 'mute'),
    ta, h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn fill sm', text: 'Check my steps', onclick: check }), h('span', { class: 'small', text: 'Checked by maths, not AI' })), sum, list));
  ta.focus({ preventScroll: true });
  ta.setSelectionRange(ta.value.length, ta.value.length);
}
function explainSlip(before, r, id) {
  if (S.busy) { tutor(p('One answer at a time. Ask again when this one finishes.')); return; }
  student(`Explain this step: ${r.src}`);
  live(`I was solving an equation.${before ? ` My line was: ${before}.` : ''} Then I wrote: ${r.src}. A checker says: ${r.msg}${r.fix ? ` The right line is: ${r.fix}.` : ''} Explain my mistake in two or three short sentences, with one small example using different numbers. Do not solve the whole question.`, id);
}

function helpAnswer(id) {
  newFlow();
  S.expect = null;
  student('', [id]);
  live('Help me answer this exercise question. Do not write the full answer. Give me a starting point in one or two sentences and tell me which line of the book to read.', id, {
    after: () => tutor(h('div', { class: 'row' },
      lbtn('Show a model answer', () => { student('Show me a model answer.'); live('Now give a model answer to that exercise question, in 2 to 4 sentences, as a student should write it in an exam.', id); }))),
  });
}
function explainInChat(ids) {
  const b = book();
  ids = ids.slice(0, 3);
  student('', ids);
  const ex = ids.map(id => b.lines[id].ex).find(Boolean);
  live(ids.length > 1 ? `Explain these lines in plain words: ${ids.map(i => `[${i}]`).join(' ')}` : 'Explain this line in plain words.', ids[0], {
    after: () => ex ? tutor(h('div', { class: 'row' }, lbtn('Walk through this example', () => walk(ex)))) : null,
  });
}

async function predictions() {
  const wait1 = thinking();
  const d = await analysisNow();
  if (!d || !d.predict.length) { fill(wait1, p('I could not read this page for likely questions just now. Try again in a moment.')); return; }
  newFlow();
  fill(wait1, p('These are likely from this page. Likely, not guaranteed.'), h('div', { class: 'row' }, d.predict.map(x => lbtn(x.q, () => likely(x), 'btn quiet sm'))));
}
function likely(x) {
  newFlow();
  setChatBig(true);
  tutor(p(`Likely question · ${x.marks} marks`, 'eyebrow'), p(x.q), p('Type your answer, or ask to see a model answer.', 'mute'),
    h('div', { class: 'row' }, fbtn('Show a model answer', () => showModel(x)), lbtn('Add it to practice', () => {
      addSet({ title: `${book().subject} · Likely question`, bookId: S.bookId, request: x.q, questions: [{ type: 'open', q: x.q, marks: x.marks, model: x.model, line: x.line }] });
      tutor(p('Added to Practice.'), h('div', { class: 'row' }, lbtn('Open practice', () => { location.hash = 'assignments'; })));
    })));
  S.expect = { type: 'open', pred: x };
}
function showModel(x) {
  S.expect = null;
  tutor(p('Model answer', 'eyebrow'), p(x.model));
  if (x.line) pointAt([x.line], 'Where the book says it');
}
async function markLikely(x, answer) {
  const wait1 = thinking();
  try {
    const r = await askJson('mark', { q: x.q, model: x.model, answer, marks: x.marks });
    fill(wait1, h('div', { class: 'row' }, h('span', { class: 'tag', text: 'Live AI' }), r.score != null ? h('span', { class: 'tag fill', text: `About ${r.score} / ${x.marks}` }) : null), p(String(r.feedback || '')));
  } catch (e) { fill(wait1, p(errText(e))); }
  tutor(p('Here’s a model answer to compare with yours.'), p(x.model));
  if (x.line) pointAt([x.line], 'Where the book says it');
}

// ---------------------------------------------------------------- practice sets
function updateSetCount() {
  const open = S.sets.filter(s => s.questions.some(q => !q.st?.checked)).length;
  R.setCount.hidden = !open;
  R.setCount.textContent = open;
}
function addSet(s) {
  const set = { id: uid(), createdAt: Date.now(), ...s, questions: s.questions.map(q => ({ ...q, st: { checked: false } })) };
  S.sets.unshift(set);
  S.curSet = set.id;
  fb.saveSet(set);
  updateSetCount();
  if (S.view === 'assignments') renderAssignments();
  return set;
}
let setSaveTimer = 0;
function saveSetSoon(set) { clearTimeout(setSaveTimer); setSaveTimer = setTimeout(() => fb.saveSet(set), 600); }

function parseCount(text) {
  const t = text.replace(/\b(?:page|pg|p\.|chapter|ch\.?|section|sec|exercise|example|question|q|ex)\s*\d+(\.\d+)?/gi, ' ');
  const m = t.match(/(?:^|\s)(\d{1,2})(?=\s|$|[^\d.])/);
  if (!m) return { n: 5, clamped: false };
  const n = +m[1];
  return { n: Math.max(3, Math.min(8, n)), clamped: n < 3 || n > 8 };
}
// Build a set from what the student typed. Resolves to {set} or {say}.
async function makeSet(text) {
  let bookId = S.bookId;
  if (/math|equation|algebra|\bsums?\b/i.test(text) && !book().isMaths) bookId = 'math';
  else if (/science|mixture/i.test(text) && book().isMaths) bookId = 'sci';
  const b = S.books[bookId];
  const sameBook = bookId === S.bookId;
  const counted = parseCount(text);
  const revise = /revis|revision|whole[- ]chapter test|test me on (the )?(whole|everything)/i.test(text);
  const kind = revise ? 'revise' : /likely|\bexam\b|predict|important/i.test(text) ? 'predict' : 'bank';
  const n = revise && !/\d/.test(text) ? 8 : counted.n, clamped = counted.clamped;
  let scope, title, page = sameBook ? S.page : 0, only = null;
  const pm = text.match(/\b(?:page|pg|p\.)\s*(\d+)/i);
  if (/highlight/i.test(text)) {
    const ids = [...S.hl].filter(k => k.startsWith(bookId + ':')).map(k => k.split(':')[1]).filter(id => b.lines[id]);
    if (!ids.length) return { say: 'Highlight a line or two in the book first.' };
    only = [...new Set(ids.map(id => b.lines[id].page))].slice(0, 5);
    page = only[0];
    scope = `the ideas in these highlighted lines: ${ids.slice(0, 12).join(', ')}`;
    title = 'My highlights';
  } else if (pm) {
    const k = +pm[1] - 1;
    if (k < 0 || k >= b.pages.length) return { say: `This book has ${plural(b.pages.length, 'page')}, so there is no page ${pm[1]}.` };
    page = k; only = [k];
    scope = `page ${k + 1} only`;
    title = b.pages[k].title;
  } else if (revise || /whole chapter|\bchapter\b|everything|whole book/i.test(text)) {
    only = samplePages(b, 5); page = only[0];
    scope = revise
      ? `a revision test across the whole chapter: at least one question from each page above, a mix of question types, easier first and harder at the end, the way a school test would ask`
      : 'the whole book, spread across the pages above';
    title = revise ? 'Revision test' : b.own ? 'Whole book' : `${b.chapter} (whole chapter)`;
  } else if (/this (topic|page|part|bit)|\bhere\b/i.test(text) || !/\b(on|about)\s+\w/i.test(text)) {
    page = sameBook ? S.page : 0; only = [page];
    scope = `page ${page + 1} only (the page open in the reader)`;
    title = b.pages[page].title;
  } else {
    const topic = (text.match(/\b(?:on|about)\s+(.+)$/i) || [])[1] || '';
    only = pagesAbout(b, topic.split(/[^\p{L}\p{N}]+/u));
    if (!only.length) only = samplePages(b, 5);
    page = only[0];
    scope = 'the topic the student named. If that topic is not in this book, use the pages above and put a short sentence saying so in "note"';
    title = null;
  }
  const avoid = S.sets.filter(s => s.bookId === bookId).flatMap(s => s.questions.map(q => q.q)).slice(0, 30);
  const d = await askJson('quiz', { text: bookText(b, page, 0, only), page, request: text, n: Math.min(8, n + 2), kind, scope, maths: b.isMaths, avoid });
  const ok = q => {
    if (!q || !q.q) return false;
    if (q.type === 'mcq') return Array.isArray(q.options) && q.options.length >= 2 && +q.answer >= 0 && +q.answer < q.options.length;
    if (q.type === 'num') return Number.isFinite(+q.answer);
    if (q.type === 'open') return !!q.model;
    return false;
  };
  let qs = (d.questions || []).filter(ok).map(q => checkQuestion({ ...q, answer: +q.answer })).filter(Boolean).slice(0, n).map(q => ({
    type: q.type, q: String(q.q), line: b.lines[q.line] ? q.line : null,
    ...(q.type === 'mcq' ? { options: q.options.map(String).slice(0, 5), answer: +q.answer, why: String(q.why || '') } : {}),
    ...(q.type === 'num' ? { answer: +q.answer, show: String(q.show || q.answer), pre: q.pre ? String(q.pre).slice(0, 12) : '', hint: String(q.hint || ''), steps: (q.steps || []).map(String).slice(0, 6), why: String(q.why || '') } : {}),
    ...(q.type === 'open' ? { marks: [2, 3, 5].includes(+q.marks) ? +q.marks : 2, model: String(q.model) } : {}),
  }));
  qs = [...qs.filter(q => q.type !== 'open'), ...qs.filter(q => q.type === 'open')];
  if (!qs.length) throw new Error('The tutor could not set questions just now. Try again.');
  if (!title) {
    // name the set after the page most of its questions come from
    const pages = qs.map(q => q.line ? b.lines[q.line].page : null).filter(x => x != null);
    const top = pages.sort((a, z) => pages.filter(x => x === z).length - pages.filter(x => x === a).length)[0];
    title = d.note ? (b.own ? 'Whole book' : `${b.chapter} (whole chapter)`) : top != null ? b.pages[top].title : b.title;
  }
  const notes = [];
  if (clamped) notes.push('Only 3 to 8 questions at a time');
  if (qs.length < n) notes.push(`Only ${qs.length} questions came back`);
  if (revise) qs = [...qs.filter(q => q.type === 'mcq'), ...qs.filter(q => q.type === 'num'), ...qs.filter(q => q.type === 'open')];
  const set = addSet({ title: `${b.own ? b.title : b.subject} · ${title}${kind === 'predict' ? ' · Likely questions' : ''}`, bookId, request: text, notes, questions: qs });
  return { set, say: d.note ? String(d.note) : '' };
}
async function setFromChat(text) {
  newFlow();
  S.expect = null;
  const wait1 = thinking();
  setBusy(true);
  try {
    const r = await makeSet(text);
    if (!r.set) { fill(wait1, p(r.say)); return; }
    fill(wait1, r.say ? p(r.say) : null, p(`Set: ${plural(r.set.questions.length, 'question')} on ${r.set.title.split(' · ').slice(1).join(' · ')}.`),
      h('div', { class: 'row' }, lbtn('Open practice', () => { S.curSet = r.set.id; location.hash = 'assignments'; }, 'btn fill sm')));
  } catch (e) { fill(wait1, p(errText(e))); }
  finally { setBusy(false); }
}

function renderAssignments() {
  const v = R.views.assignments;
  const input = h('input', { class: 'input', id: 'set-ask', placeholder: 'Quiz me on this topic', maxlength: 300, autocomplete: 'off', 'aria-label': 'What do you want to practise?' });
  const btn = h('button', { class: 'btn fill', type: 'submit', text: S.setBusy ? 'Setting…' : 'Set it', disabled: S.setBusy });
  const msg = h('p', { class: 'status-line', role: 'status', text: S.setMsg });
  const go1 = async t => {
    if (S.setBusy) return;
    S.setBusy = true; S.setMsg = 'Setting your questions…';
    renderAssignments();
    try { const r = await makeSet(t || 'Quiz me on this topic'); S.setMsg = r.set ? (r.say || '') : r.say; }
    catch (e) { S.setMsg = errText(e); }
    S.setBusy = false;
    if (S.view === 'assignments') { renderAssignments(); $('.set', R.views.assignments)?.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); }
  };
  const b = book();
  const chips = ['Revise the whole chapter', 'Quiz me on this topic', b.isMaths ? '5 questions on this page' : 'Give me questions in maths', 'Likely exam questions on this page'];
  if ([...S.hl].length) chips.push('Quiz me on my highlights');
  const cur = S.sets.find(s => s.id === S.curSet) || S.sets[0];
  const earlier = S.sets.filter(s => s !== cur);
  v.replaceChildren(h('div', { class: 'col-wide' },
    h('p', { class: 'eyebrow', text: 'Practice' }),
    h('h1', { class: 'display', text: 'Ask for practice.' }),
    h('p', { class: 'mute', text: 'Say what you want in your own words. The tutor sets the questions from your book and marks them.' }),
    h('div', { class: 'block askblock' },
      h('form', { class: 'row', style: 'flex-wrap:nowrap', onsubmit: e => { e.preventDefault(); go1(input.value.trim()); } }, input, btn),
      h('div', { class: 'chips end', style: 'padding:0;-webkit-mask-image:none;flex-wrap:wrap' }, chips.map(c => h('button', { type: 'button', text: c, disabled: S.setBusy, onclick: () => go1(c) }))),
      h('p', { class: 'small', text: `This topic = ${b.subject} · ${b.own ? b.pages[S.page].title : b.pages[S.page].sec + ' ' + b.pages[S.page].title} (the page open in your reader)` }),
      msg),
    cur ? renderSet(cur) : h('p', { class: 'mute', text: 'No sets yet. Ask for one above.' }),
    earlier.length ? h('div', { class: 'earlier' }, h('p', { class: 'eyebrow', text: 'Earlier sets' }), earlier.map(s => h('div', { class: 'r' },
      h('span', { class: 't', text: s.title }), h('span', { class: 'small', text: setStatus(s) }),
      h('button', { type: 'button', class: 'btn quiet sm', text: 'Open', onclick: () => { S.curSet = s.id; renderAssignments(); scrollTo(0, 0); R.views.assignments.scrollTop = 0; } })))) : null,
  ));
}
const qMarks = q => q.type === 'mcq' ? 1 : q.type === 'num' ? 2 : q.marks || 2;
function setStatus(s) {
  const done = s.questions.filter(q => q.st?.checked);
  if (done.length === s.questions.length) return `${done.reduce((a, q) => a + (q.st.score || 0), 0)} / ${s.questions.reduce((a, q) => a + qMarks(q), 0)}`;
  return `${done.length} of ${s.questions.length} checked`;
}
function renderSet(set) {
  const total = set.questions.reduce((a, q) => a + qMarks(q), 0);
  const head = h('div', { class: 'set-head' },
    h('p', { class: 'eyebrow', style: 'color:var(--ink)', text: set.title }),
    h('p', { class: 'small', text: `${plural(set.questions.length, 'question')} · ${plural(total, 'mark')} · ${setStatus(set)}` }),
    set.notes?.length ? h('p', { class: 'small', text: set.notes.join(' · ') }) : null);
  const wrap = h('div', { class: 'block set' }, head);
  const result = h('div');
  const redraw = () => { head.children[1].textContent = `${plural(set.questions.length, 'question')} · ${plural(total, 'mark')} · ${setStatus(set)}`; drawResult(); updateSetCount(); saveSetSoon(set); };
  const drawResult = () => {
    if (!set.questions.every(q => q.st?.checked)) { result.replaceChildren(); return; }
    const got = set.questions.reduce((a, q) => a + (q.st.score || 0), 0);
    const b = S.books[set.bookId];
    const lost = new Map();
    for (const q of set.questions) { const pg = q.line && b?.lines[q.line] ? b.lines[q.line].page : null; if (pg != null) lost.set(pg, (lost.get(pg) || 0) + qMarks(q) - (q.st.score || 0)); }
    const weak = [...lost.entries()].filter(([, l]) => l > 0).sort((a, z) => z[1] - a[1])[0];
    const had = !!result.firstChild;
    result.replaceChildren(h('div', { class: 'result', style: 'border-top:2px solid var(--ink)' },
      h('div', { class: 'row', style: 'align-items:baseline' }, h('span', { class: 'score', text: `${got}/${total}` }), h('span', { class: 'small', text: 'Marks' })),
      p(weak && b ? `Weak spot: ${b.own ? b.pages[weak[0]].title : b.pages[weak[0]].sec + ' ' + b.pages[weak[0]].title}` : 'No weak spots in this set.'),
      h('div', { class: 'row' },
        weak && b ? lbtn('Go over it with the tutor', () => { location.hash = 'reader'; if (S.bookId !== set.bookId) switchBook(set.bookId); setTimeout(() => { teach(weak[0]); R.input.focus(); }, 0); }, 'btn fill sm') : null,
        lbtn('New set on this topic', async () => { location.hash = 'assignments'; S.setBusy = true; S.setMsg = 'Setting your questions…'; renderAssignments(); try { const r = await makeSet(set.request || set.title); S.setMsg = r.say || ''; } catch (e) { S.setMsg = errText(e); } S.setBusy = false; renderAssignments(); }))));
    if (!had) setTimeout(() => result.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }), 50);
  };
  set.questions.forEach((q, i) => wrap.append(renderQ(set, q, i, redraw)));
  wrap.append(result);
  drawResult();
  return wrap;
}
function renderQ(set, q, i, redraw) {
  q.st = q.st || { checked: false };
  const el = h('div', { class: 'q' });
  const b = S.books[set.bookId];
  const again = () => { const n = renderQ(set, q, i, redraw); el.replaceWith(n); redraw(); return n; };
  const seeIt = () => q.line && b?.lines[q.line] ? h('div', { class: 'row' }, h('button', { type: 'button', class: 'link', text: 'See it in the book', onclick: () => {
    location.hash = 'reader';
    setTimeout(() => { go(set.bookId, b.lines[q.line].page, [q.line], 'Practice', true); tutor(p('This is where the book covers it.')); focusLine(q.line); }, 0);
  } })) : null;
  const kids = [h('p', { class: 'small', text: `Q${i + 1} · ${plural(qMarks(q), 'mark')}` }), h('p', { class: 'q-text', style: 'margin:0', text: q.q })];
  if (q.type === 'mcq') {
    let chosen = q.st.pick ?? null;
    const check = h('button', { type: 'button', class: 'btn fill sm', text: 'Check', disabled: chosen == null || q.st.checked, hidden: q.st.checked });
    const opts = q.options.map((o, k) => {
      const right = q.st.checked && k === q.answer, mine = q.st.checked && k === q.st.pick && k !== q.answer;
      return h('button', { type: 'button', role: 'radio', class: 'opt' + (mine ? ' wrong' : ''), 'aria-checked': String(chosen === k), disabled: q.st.checked,
        onclick: e => { chosen = k; q.st.pick = k; opts.forEach((x, j) => x.setAttribute('aria-checked', String(j === k))); check.disabled = false; } },
        h('span', { class: 'box' }), h('span', { text: o }), right ? h('span', { class: 'tag fill', text: '✓ Correct' }) : mine ? h('span', { class: 'tag dash', text: '✕ Your answer' }) : null);
    });
    check.onclick = () => { if (chosen == null) return; q.st = { checked: true, pick: chosen, score: chosen === q.answer ? 1 : 0 }; again().querySelector('.q-text')?.focus?.(); };
    kids.push(h('div', { class: 'opts', role: 'radiogroup', 'aria-label': `Question ${i + 1} options` }, opts), h('div', { class: 'row' }, check));
    if (q.st.checked && q.why) kids.push(p(q.why, 'mute'));
  } else if (q.type === 'num') {
    const inp = h('input', { class: 'input', inputmode: 'decimal', autocomplete: 'off', 'aria-label': `Answer to question ${i + 1}`, value: q.st.draft || '', disabled: q.st.checked });
    inp.oninput = () => { q.st.draft = inp.value; };
    const say = h('p', { class: 'err', hidden: true });
    const hintP = h('p', { class: 'mute', text: q.st.hint ? `Hint: ${q.hint}` : '', hidden: !q.st.hint });
    const check = h('button', { type: 'button', class: 'btn fill sm', text: 'Check', hidden: q.st.checked, onclick: () => {
      let v = inp.value.trim();
      if (q.pre && v.toLowerCase().startsWith(q.pre.toLowerCase())) v = v.slice(q.pre.length);
      const n = parseNum(v);
      if (n == null) { say.textContent = 'Type a number first.'; say.hidden = false; inp.focus(); return; }
      q.st = { ...q.st, checked: true, draft: v.trim(), score: Math.abs(n - q.answer) < 1e-6 ? 2 : 0 };
      again();
    } });
    inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); check.click(); } };
    kids.push(h('div', { class: 'numrow' }, q.pre ? h('span', { class: 'mono', text: q.pre }) : null, inp, check,
      !q.st.checked && q.hint && !q.st.hint ? h('button', { type: 'button', class: 'btn quiet sm', text: 'Hint', onclick: e => { q.st.hint = true; hintP.hidden = false; hintP.textContent = `Hint: ${q.hint}`; e.currentTarget.remove(); saveSetSoon(set); } }) : null,
      q.st.checked ? h('span', { class: q.st.score ? 'tag fill' : 'tag dash', text: q.st.score ? '✓ Correct' : '✕ Not yet' }) : null), say, hintP);
    if (q.st.checked) {
      if (!q.st.score) { kids.push(p(`The answer is ${q.show}.`)); if (q.steps?.length) kids.push(h('ol', { style: 'margin:0;padding-left:22px' }, q.steps.map(s => h('li', { text: s })))); }
      else if (q.why) kids.push(p(q.why, 'mute'));
    }
  } else {
    const ta = h('textarea', { class: 'input', 'aria-label': `Your answer to question ${i + 1}`, maxlength: 1500, value: q.st.draft || '', disabled: q.st.checked });
    ta.oninput = () => { q.st.draft = ta.value; aiBtn.hidden = words(ta.value) < 3; };
    const aiBtn = h('button', { type: 'button', class: 'btn fill sm', text: 'Check my answer with AI', hidden: q.st.checked || words(q.st.draft || '') < 3, onclick: async () => {
      aiBtn.disabled = true; aiBtn.textContent = 'Checking…';
      try {
        const r = await askJson('mark', { q: q.q, model: q.model, answer: ta.value, marks: qMarks(q) });
        const sc = Math.max(0, Math.min(qMarks(q), Math.round((+r.score || 0) * 2) / 2));
        q.st = { ...q.st, checked: true, score: sc, feedback: String(r.feedback || ''), showModel: true, by: 'ai' };
        again();
      } catch (e) { aiBtn.disabled = false; aiBtn.textContent = 'Check my answer with AI'; fbk.textContent = errText(e); fbk.hidden = false; }
    } });
    const fbk = h('p', { class: 'err', hidden: true });
    kids.push(ta);
    if (!q.st.checked) kids.push(h('div', { class: 'row' }, aiBtn, !q.st.showModel ? h('button', { type: 'button', class: 'btn sm', text: 'Show model answer', onclick: () => { q.st.showModel = true; again(); } }) : null), fbk);
    if (q.st.feedback) kids.push(h('div', { class: 'model' }, h('div', { class: 'row' }, h('span', { class: 'tag', text: 'Live AI' }), h('span', { class: 'tag fill', text: `${q.st.score} / ${qMarks(q)}` })), p(q.st.feedback)));
    if (q.st.showModel) kids.push(h('div', { class: 'model' }, h('p', { class: 'eyebrow', text: 'Model answer' }), p(q.model)));
    if (q.st.showModel && !q.st.checked) kids.push(h('div', { class: 'row' }, h('span', { class: 'mute', text: 'How did you do?' }),
      lbtn('I had it', () => { q.st = { ...q.st, checked: true, score: qMarks(q), by: 'self' }; again(); }), lbtn('Not yet', () => { q.st = { ...q.st, checked: true, score: 0, by: 'self' }; again(); })));
  }
  if (q.st.checked) kids.push(seeIt());
  el.replaceChildren(...kids.filter(Boolean));
  return el;
}

// ---------------------------------------------------------------- your books
function renderBooks() {
  const v = R.views.books;
  const fTitle = h('input', { class: 'input', id: 'book-title', maxlength: 60, placeholder: 'e.g. Motion' });
  const fSub = h('select', { class: 'input', id: 'book-subject' }, ['Science', 'Maths', 'Social Science', 'English', 'Other'].map(s => h('option', { text: s, value: s })));
  const fText = h('textarea', { class: 'input', id: 'book-text', style: 'min-height:220px;font-family:var(--book)', maxlength: 300000,
    placeholder: 'Paste the chapter here, or upload a PDF above.\n\nStart a line with # for a heading. A line with --- starts a new page.' });
  const msg = h('p', { class: 'status-line', role: 'status' });
  const own = S.order.filter(id => S.books[id].own);
  // PDF: pull the words out (pictures are left behind) and drop them in the text box to check before adding.
  // A long PDF (a whole textbook) first asks which chapter or pages to read.
  const fPdf = h('input', { type: 'file', id: 'book-pdf', accept: 'application/pdf,.pdf', class: 'sr' });
  const pdfBtn = h('button', { type: 'button', class: 'btn', text: 'Upload a PDF', onclick: () => fPdf.click() });
  const picker = h('div', { class: 'model', hidden: true });
  let pdf = null;
  const readPdf = async (from, to, title) => {
    pdfBtn.disabled = true;
    picker.querySelectorAll('button,select,input').forEach(x => (x.disabled = true));
    try {
      const { MAX_PAGES } = await import('./pdf.js');
      const r = await pdf.read(from, to, (n, t) => { msg.textContent = `Reading page ${n} of ${t}…`; });
      fText.value = r.text.slice(0, 300000);
      if (title) fTitle.value = title.slice(0, 60);
      const cut = to - from + 1 > MAX_PAGES ? ` Only ${MAX_PAGES} pages fit at a time, so it stopped at page ${r.to}.` : '';
      msg.textContent = `Read pages ${r.from} to ${r.to}: words only, pictures left out.${cut}${r.text.length > 300000 ? ' The text was cut to fit.' : ''} Check the text below, then press Add book.`;
      fText.focus({ preventScroll: true });
      fText.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
    } catch (e) { msg.textContent = '✕ ' + (e?.message || 'Those pages could not be read.'); }
    finally { pdfBtn.disabled = false; picker.querySelectorAll('button,select,input').forEach(x => (x.disabled = false)); }
  };
  fPdf.addEventListener('change', async () => {
    const file = fPdf.files?.[0];
    fPdf.value = '';
    if (!file) return;
    if (file.size > 100 * 1024 * 1024) { msg.textContent = '✕ That PDF is over 100 MB. Try a smaller file.'; return; }
    pdf?.close(); pdf = null;
    picker.hidden = true;
    pdfBtn.disabled = true;
    msg.textContent = 'Opening the PDF…';
    const name = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
    try {
      const { openPdf } = await import('./pdf.js');
      pdf = await openPdf(file);
    } catch (e) { msg.textContent = '✕ ' + (e?.message || 'That PDF could not be read.'); pdfBtn.disabled = false; return; }
    pdfBtn.disabled = false;
    if (!fTitle.value.trim()) fTitle.value = name.slice(0, 60);
    if (pdf.pages <= 30) { readPdf(1, pdf.pages); return; }
    // long PDF: pick a chapter (from the PDF's bookmarks) or a page range
    const from = h('input', { class: 'input', type: 'number', id: 'pdf-from', min: 1, max: pdf.pages, value: '1', style: 'width:90px' });
    const to = h('input', { class: 'input', type: 'number', id: 'pdf-to', min: 1, max: pdf.pages, value: String(Math.min(pdf.pages, 20)), style: 'width:90px' });
    const chap = pdf.chapters.length ? h('select', { class: 'input', id: 'pdf-chapter', onchange: () => {
      const c = pdf.chapters[+chap.value];
      if (c) { from.value = c.from; to.value = c.to; }
    } }, h('option', { value: '', text: 'Choose a chapter…' }), pdf.chapters.map((c, i) => h('option', { value: String(i), text: `${c.title} (pages ${c.from}–${c.to})` }))) : null;
    picker.replaceChildren(...[
      h('p', { class: 'eyebrow', text: `This PDF has ${pdf.pages} pages` }),
      h('p', { style: 'margin:0', text: pdf.chapters.length ? 'Pick the chapter you are studying, or type the pages.' : 'Type the pages of the chapter you are studying.' }),
      chap ? h('div', { class: 'field' }, h('label', { for: 'pdf-chapter', text: 'Chapter' }), chap) : null,
      h('div', { class: 'row' }, h('label', { for: 'pdf-from', class: 'small', text: 'From page' }), from, h('label', { for: 'pdf-to', class: 'small', text: 'to' }), to,
        h('button', { type: 'button', class: 'btn fill sm', text: 'Read these pages', onclick: () => {
          const f = +from.value, t = +to.value;
          if (!(f >= 1 && t >= f && t <= pdf.pages)) { msg.textContent = `✕ Pages go from 1 to ${pdf.pages}, and "to" can't be before "from".`; return; }
          const c = chap && pdf.chapters[+chap.value];
          readPdf(f, t, c && c.from === f && c.to === t ? c.title : null);
        } }))].filter(Boolean));
    picker.hidden = false;
    msg.textContent = '';
    (chap || from).focus();
  });
  v.replaceChildren(h('div', { class: 'col-wide' },
    h('p', { class: 'eyebrow', text: 'Your books' }),
    h('h1', { class: 'display', text: 'Bring your own chapter.' }),
    h('p', { class: 'mute', text: 'Upload your textbook as a PDF, or paste a chapter. The tutor can explain its lines, teach its pages and set questions from it, the same as the sample books.' }),
    h('div', { class: 'block earlier', style: 'padding:6px 16px' },
      S.order.map(id => { const b = S.books[id]; return h('div', { class: 'r' },
        h('span', { class: 't', text: b.own ? b.title : `${b.subject} · ${b.chapter} · ${b.title}` }),
        h('span', { class: 'small', text: b.own ? `${b.subject} · ${plural(b.pages.length, 'page')}` : 'Sample' }),
        h('button', { type: 'button', class: 'btn sm', text: 'Read', onclick: () => { switchBook(id); location.hash = 'reader'; } }),
        b.own ? h('button', { type: 'button', class: 'btn quiet sm', text: 'Remove', onclick: e => {
          const btn = e.currentTarget;
          if (btn.dataset.sure !== '1') { btn.dataset.sure = '1'; btn.textContent = 'Remove for good'; return; }
          fb.dropOwnBook(id);
          if (S.bookId === id) switchBook('sci', true);
          delete S.books[id]; S.order = S.order.filter(x => x !== id); S.ownRaw = S.ownRaw.filter(x => x.id !== id);
          renderBar(); renderBooks();
        } }) : null); })),
    h('form', { class: 'block askblock', novalidate: true, onsubmit: e => {
      e.preventDefault();
      const title = fTitle.value.trim(), text = fText.value.trim();
      if (!title) { msg.textContent = '✕ Give the book a title.'; fTitle.focus(); return; }
      if (words(text) < 30) { msg.textContent = '✕ Paste at least a few sentences (30 words or more).'; fText.focus(); return; }
      if (own.length >= 10) { msg.textContent = '✕ You can keep 10 books. Remove one first.'; return; }
      const raw = { id: 'u' + uid(), title, subject: fSub.value, text: text.slice(0, 300000), createdAt: Date.now() };
      const b = addOwnBook(raw);
      if (!b) { msg.textContent = '✕ That text did not turn into pages. Try adding blank lines between paragraphs.'; return; }
      fb.saveOwnBook(raw);
      renderBar();
      switchBook(raw.id);
      location.hash = 'reader';
    } },
      h('p', { class: 'eyebrow', text: 'Add a book' }),
      h('div', { class: 'row' }, pdfBtn, fPdf, h('span', { class: 'small', text: 'Reads the words, leaves out the pictures' })),
      picker,
      h('div', { class: 'field' }, h('label', { for: 'book-title', text: 'Title' }), fTitle),
      h('div', { class: 'field' }, h('label', { for: 'book-subject', text: 'Subject' }), fSub),
      h('div', { class: 'field' }, h('label', { for: 'book-text', text: 'Chapter text' }), fText),
      h('div', { class: 'row' }, h('button', { class: 'btn fill', type: 'submit', text: 'Add book' })),
      msg,
      S.guest ? h('p', { class: 'small', text: 'Guest books stay on this device only. Log in with Google or email to keep them.' }) : h('p', { class: 'small', text: 'Saved to your account. Only you can see it.' })),
  ));
}

// dev only: lets the test pass poke at the app
if (import.meta.env.DEV) window.__margin = { askJson, S, bookText, makeSet };
