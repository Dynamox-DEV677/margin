// Turns a textbook PDF into Margin's book text: words only, pictures and their captions left behind.
// Output uses the same plain format as pasting a chapter: "# Heading", blank line between
// paragraphs, and a line with "---" between PDF pages.
// Loaded only when a student picks a PDF, so the reader stays small.

export const MAX_PAGES = 80;

// Open a PDF. Returns { pages, chapters:[{title, from, to}], read(from, to, onProgress), close() }.
export async function openPdf(file) {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;

  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data, isEvalSupported: false });
  let doc;
  try { doc = await task.promise; }
  catch (e) {
    if (e?.name === 'PasswordException') throw new Error('This PDF is locked with a password. Open it, save a copy without the password, and try again.');
    throw new Error('That file could not be read as a PDF.');
  }
  const pages = doc.numPages;
  const chapters = await outlineChapters(doc, pages).catch(() => []);

  async function read(from = 1, to = pages, onProgress = () => {}) {
    from = Math.max(1, Math.min(pages, from | 0));
    to = Math.max(from, Math.min(pages, to | 0, from + MAX_PAGES - 1));
    const out = [];
    for (let n = from; n <= to; n++) {
      onProgress(n - from + 1, to - from + 1);
      const page = await doc.getPage(n);
      const { width } = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      out.push(pageRows(tc.items, width));
      page.cleanup?.();
    }
    if (out.reduce((s, p) => s + p.length, 0) < 3) throw new Error('These pages have no text in them, only pictures of pages (a scan). Margin needs a PDF where you can select the words.');
    dropRepeats(out);
    const text = out.map(rowsToText).filter(t => t.trim()).join('\n\n---\n\n');
    return { text, from, to };
  }
  const close = () => { try { task.destroy(); } catch {} };
  return { pages, chapters, read, close };
}

// The PDF's own bookmarks, as chapters with page ranges (NCERT books have these).
async function outlineChapters(doc, pages) {
  let items = (await doc.getOutline()) || [];
  if (items.length === 1 && items[0].items?.length > 1) items = items[0].items;
  const list = [];
  for (const it of items.slice(0, 60)) {
    let dest = it.dest;
    if (typeof dest === 'string') dest = await doc.getDestination(dest);
    if (!Array.isArray(dest) || !dest[0]) continue;
    const idx = typeof dest[0] === 'number' ? dest[0] : await doc.getPageIndex(dest[0]).catch(() => null);
    if (idx == null) continue;
    list.push({ title: String(it.title || '').replace(/\s+/g, ' ').trim().slice(0, 80) || `From page ${idx + 1}`, from: idx + 1 });
  }
  list.sort((a, b) => a.from - b.from);
  const uniq = list.filter((c, i) => !i || c.from !== list[i - 1].from);
  uniq.forEach((c, i) => { c.to = i < uniq.length - 1 ? Math.max(c.from, uniq[i + 1].from - 1) : pages; });
  return uniq.length >= 2 ? uniq : [];
}

// --- one PDF page -> rows of text, top to bottom, in reading order
function pageRows(items, width) {
  // A space the PDF draws on its own is kept as a flag on the next word, so "HOW CAN WE" stays apart.
  const words = [];
  let space = false;
  for (const it of items) {
    if (!it.str || !Array.isArray(it.transform)) { if (it.hasEOL) space = true; continue; }
    if (!it.str.trim()) { space = true; continue; }
    const size = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
    words.push({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width || it.str.length * size * 0.5, size, sp: space || /^\s/.test(it.str) });
    space = /\s$/.test(it.str) || !!it.hasEOL;
  }
  if (!words.length) return [];

  // Drop caps: a big first letter drawn on its own ("Q" + "uestions"). Glue it to the word it starts.
  const sizes = words.map(w => w.size).sort((a, b) => a - b);
  const median = sizes[Math.floor(sizes.length / 2)];
  for (const cap of words.filter(w => /^[A-Z]$/.test(w.s.trim()) && w.size >= median * 1.6)) {
    const next = words
      .filter(w => w !== cap && /^[a-z]/.test(w.s) && w.x >= cap.x + cap.w - 2 && w.x <= cap.x + cap.w + cap.size && Math.abs(w.y - cap.y) <= cap.size)
      .sort((a, b) => Math.abs(a.y - cap.y) - Math.abs(b.y - cap.y) || a.x - b.x)[0];
    if (next) { next.s = cap.s.trim() + next.s; next.x = cap.x; next.w += cap.w; next.sp = cap.sp; cap.s = ''; }
  }
  for (let i = words.length - 1; i >= 0; i--) if (!words[i].s) words.splice(i, 1);

  // Two-column page? Read the left column fully, then the right one.
  const mid = width / 2;
  const left = words.filter(w => w.x + w.w < mid + 4), right = words.filter(w => w.x > mid - 4), across = words.length - left.length - right.length;
  if (left.length > 20 && right.length > 20 && across < words.length * 0.08) {
    return [...groupRows(left), ...groupRows(right)];
  }
  return groupRows(words);
}

function groupRows(words) {
  words.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const w of words) {
    // a subscript or superscript (CO₂, 10⁵) sits a little above or below its row: keep it in the row
    const r = rows.find(r => Math.abs(r.y - w.y) < Math.max(2, Math.max(r.size, w.size) * 0.55) && (w.size < r.size * 0.85 || Math.abs(r.y - w.y) < Math.min(r.size, w.size) * 0.5));
    if (r) { r.words.push(w); if (w.size >= r.size) { r.size = w.size; r.y = w.y; } }
    else rows.push({ y: w.y, size: w.size, words: [w] });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map(r => {
    r.words.sort((a, b) => a.x - b.x);
    // Fancy titles are often drawn several times on top of themselves (a shadow effect): keep one copy.
    const kept = [];
    for (const w of r.words) if (!kept.some(k => k.s === w.s && Math.abs(k.x - w.x) < Math.max(1.5, w.size * 0.35) && Math.abs(k.y - w.y) < w.size * 0.35)) kept.push(w);
    r.words = kept;
    let t = '';
    let end = null;
    for (const w of r.words) {
      // sub/superscript (smaller AND raised or lowered): no space before it. Small caps are smaller but sit on the line.
      const small = w.size < r.size * 0.85 && Math.abs(w.y - r.y) > r.size * 0.12;
      if (end != null && (w.sp || (!small && w.x - end > w.size * 0.25)) && !t.endsWith(' ') && !w.s.startsWith(' ')) t += ' ';
      t += w.s;
      end = w.x + w.w;
    }
    t = t.replace(/_{3,}/g, ' ').replace(/\s+/g, ' ').trim();
    return { y: r.y, size: r.size, x: r.words[0].x, t };
  }).filter(r => r.t);
}

// Running headers, footers, page numbers and picture captions: remove them.
function dropRepeats(pages) {
  const key = t => t.toLowerCase().replace(/\s+/g, ' ').trim();
  const count = new Map();
  for (const rows of pages) for (const k of new Set(rows.map(r => key(r.t)))) count.set(k, (count.get(k) || 0) + 1);
  const limit = Math.max(3, Math.ceil(pages.length * 0.3));
  for (let i = 0; i < pages.length; i++) {
    pages[i] = pages[i].filter(r => {
      if (/^[(\[]?[\divxlc]+[)\]]?$/i.test(r.t.replace(/[\s.\-–—|]/g, '')) && r.t.length < 12) return false;   // page number: 12, (iv), - 7 -
      if (/^(fig(ure)?|picture|image|photo)\.?\s*\d+(\.\d+)*\s*[:.)]?/i.test(r.t)) return false;              // caption of a picture that is gone
      // a short line with no digits that appears on many pages is a running header or footer
      return !(pages.length >= 3 && r.t.length < 70 && !/\d/.test(r.t) && (count.get(key(r.t)) || 0) >= limit);
    });
  }
}

// --- rows -> paragraphs and headings
function rowsToText(rows) {
  if (!rows.length) return '';
  const sizes = rows.map(r => r.size).sort((a, b) => a - b);
  const body = sizes[Math.floor(sizes.length / 2)];
  const gaps = [];
  for (let i = 1; i < rows.length; i++) { const g = rows[i - 1].y - rows[i].y; if (g > 0 && g < body * 3) gaps.push(g); }
  gaps.sort((a, b) => a - b);
  const lineGap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : body * 1.2;

  const out = [];
  let para = '';
  const flush = () => { if (para.trim()) out.push(para.trim()); para = ''; };
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    const heading = r.size > body * 1.15 && r.t.length <= 90 && !/[.,;]$/.test(r.t);
    const gap = prev ? prev.y - r.y : 0;
    const newPara = !prev || gap > lineGap * 1.45 || gap < 0 || Math.abs(r.size - prev.size) > body * 0.15
      || (/[.?!:]$/.test(prev.t) && r.x > prev.x + body * 1.2)       // indented first line
      || /^(\d+\.|[a-z]\)|\(?[ivx]+\)|•|▪|■|–)\s/i.test(r.t);          // list item
    // A drop-cap first letter drawn as a picture is missing from the text: put it back on common headings.
    if (heading) { flush(); out.push('# ' + r.t.replace(/^uestions?\b/, 'Q$&').replace(/^ctivity\b/, 'A$&').replace(/^xercises?\b/, 'E$&').replace(/^hat you have learnt\b/, 'W$&')); return; }
    if (newPara) flush();
    if (para.endsWith('-') && /^[a-z]/.test(r.t)) para = para.slice(0, -1) + r.t;  // join "separa-" + "tion"
    else para += (para ? ' ' : '') + r.t;
  });
  flush();
  // join headings that wrapped onto two rows
  const merged = [];
  for (const p of out) {
    const last = merged[merged.length - 1];
    if (last && last.startsWith('# ') && p.startsWith('# ') && last.length < 60) merged[merged.length - 1] = last + ' ' + p.slice(2);
    else merged.push(p);
  }
  return merged.join('\n\n');
}
