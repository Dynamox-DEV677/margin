// The two sample chapters that ship with Margin. Original wording, Class 9 level.
// Each page is a list of blocks. Lines get ids (s1, s2… / m1, m2…) when the book is loaded,
// so the tutor can point at any line.
//   { k:'h', t }                 sub-heading
//   { k:'p', lines:[...] }       paragraph, one string per line
//   { k:'ex', label, q:[...], sol:[...] }   worked example
//   { k:'exr', label, items:[...] }        exercise questions

const SCIENCE = {
  id: 'sci',
  subject: 'Science',
  chapter: 'Chapter 5',
  title: 'Mixtures',
  pages: [
    {
      sec: '5.1',
      title: 'What is a mixture?',
      blocks: [
        { k: 'h', t: 'Pure substances' },
        { k: 'p', lines: [
          'Everything around you is made of matter, but not all matter is the same all the way through.',
          'A pure substance is made of only one kind of particle.',
          'Distilled water, table salt and a gold coin are examples of pure substances.',
          'A pure substance has fixed properties, such as a fixed melting point and a fixed boiling point.',
        ] },
        { k: 'h', t: 'Mixtures' },
        { k: 'p', lines: [
          'A mixture forms when two or more substances are put together without turning into new substances.',
          'The parts of a mixture keep their own properties.',
          'In a mixture of iron filings and sand, the iron is still attracted to a magnet and the sand is still gritty.',
          'The parts of a mixture can be present in any amount.',
          'You can make lemonade weak or strong just by changing how much lemon juice you add.',
        ] },
        { k: 'h', t: 'Mixtures and compounds' },
        { k: 'p', lines: [
          'A compound forms when elements join chemically in a fixed ratio.',
          'Water is a compound, because hydrogen and oxygen always join in the same ratio by mass, 1 : 8.',
          'A compound has properties that are different from those of the elements that formed it.',
          'The parts of a mixture can be separated by physical methods, such as filtering or using a magnet.',
        ] },
        { k: 'ex', label: 'Example 5.1',
          q: ['Is air a mixture or a compound? Give two reasons.'],
          sol: [
            'Air is a mixture.',
            'Its gases, such as nitrogen and oxygen, keep their own properties.',
            'The amount of each gas can change from place to place, for example near a busy road.',
            'Its gases can be separated by a physical method: cooling air until it turns liquid, then letting each gas boil off at its own temperature.',
          ] },
      ],
    },
    {
      sec: '5.2',
      title: 'Types of mixtures',
      blocks: [
        { k: 'h', t: 'Homogeneous and heterogeneous' },
        { k: 'p', lines: [
          'A homogeneous mixture has the same makeup all the way through.',
          'Salt fully dissolved in water is homogeneous, so every sip tastes equally salty.',
          'A heterogeneous mixture has parts you can tell apart, and its makeup changes from place to place.',
          'Sand in water, oil floating on water and a bowl of mixed nuts are heterogeneous.',
        ] },
        { k: 'h', t: 'Solutions' },
        { k: 'p', lines: [
          'A solution is a homogeneous mixture of two or more substances.',
          'The substance that gets dissolved is called the solute.',
          'The substance that does the dissolving, usually present in the larger amount, is called the solvent.',
          'In sugar water, sugar is the solute and water is the solvent.',
          'The particles in a solution are so small that they cannot be seen, even with a microscope, and they never settle.',
          'A beam of light passes straight through a solution, so its path cannot be seen.',
        ] },
        { k: 'h', t: 'Suspensions and colloids' },
        { k: 'p', lines: [
          'A suspension is a heterogeneous mixture in which solid particles float in a liquid and settle if it is left alone.',
          'Muddy water and chalk powder stirred into water are suspensions.',
          'A colloid has particles bigger than those in a solution but too small to see, and they do not settle.',
          'Milk, fog and smoke are colloids.',
          'The particles of a colloid scatter a beam of light, so the path of the beam becomes visible.',
          'This scattering of light by colloid particles is called the Tyndall effect.',
          'You can see it when sunlight streams through the trees on a misty morning.',
        ] },
        { k: 'ex', label: 'Example 5.2',
          q: ['Rani shines a torch through three glasses: sugar water, milk mixed with water, and copper sulphate solution. In which glass can she see the path of the beam, and why?'],
          sol: [
            'Sugar water and copper sulphate solution are both solutions.',
            'Their particles are too small to scatter light, so the beam passes through unseen.',
            'Milk mixed with water is a colloid, so its particles scatter the light.',
            'So Rani sees the beam only in the glass of milk. This is the Tyndall effect.',
          ] },
      ],
    },
    {
      sec: '5.3',
      title: 'Separating mixtures',
      blocks: [
        { k: 'h', t: 'Choosing a method' },
        { k: 'p', lines: [
          'To separate a mixture, use a property in which its parts are different.',
          'The properties used most often are particle size, magnetism, boiling point and whether a part dissolves in water.',
        ] },
        { k: 'h', t: 'Filtration and evaporation' },
        { k: 'p', lines: [
          'Filtration separates an insoluble solid from a liquid by passing the mixture through filter paper.',
          'The clear liquid that passes through is the filtrate, and the solid left on the paper is the residue.',
          'Evaporation separates a dissolved solid from its solvent by heating until the solvent turns into vapour.',
          'In salt pans by the sea, the sun evaporates sea water and leaves the salt behind.',
        ] },
        { k: 'h', t: 'Distillation and magnets' },
        { k: 'p', lines: [
          'Distillation boils a liquid, then cools its vapour so it turns back into a liquid in a separate flask.',
          'It can get pure water out of salt water, and it can separate two liquids whose boiling points are far apart.',
          'A magnet pulls iron filings out of a mixture, because only the iron is attracted to it.',
          'Some mixtures need more than one step, one for each property in which the parts differ.',
        ] },
        { k: 'ex', label: 'Example 5.3',
          q: ['How would you separate a mixture of salt, sand and iron filings?'],
          sol: [
            'First, move a magnet over the dry mixture to pull out the iron filings.',
            'Next, add water and stir, so the salt dissolves but the sand does not.',
            'Then filter the mixture, and the sand stays on the filter paper as the residue.',
            'Finally, evaporate the filtrate to get the salt back as crystals.',
          ] },
        { k: 'exr', label: 'Exercise 5.1', items: [
          'Give two ways in which a mixture is different from a compound.',
          'Say whether each is homogeneous or heterogeneous: sea water, soil, air, soda water.',
          'Why can you see a beam of light in fog but not in salt water?',
          'Which method would you use to get water back from ink, and why?',
          'Describe how you would separate chalk powder from water.',
        ] },
      ],
    },
  ],
};

const MATHS = {
  id: 'math',
  subject: 'Maths',
  chapter: 'Chapter 4',
  title: 'Linear Equations in Two Variables',
  pages: [
    {
      sec: '4.1',
      title: 'Equations with two unknowns',
      blocks: [
        { k: 'p', lines: [
          'An equation in one variable, such as 2x + 3 = 11, has exactly one solution.',
          'Here x = 4, because 2 × 4 + 3 = 11.',
          'A linear equation in two variables has two unknowns, each with power 1, such as 2x + 3y = 12.',
          'Every linear equation in two variables can be written in the standard form ax + by + c = 0.',
          'In the standard form, a, b and c are real numbers, and a and b are not both zero.',
        ] },
        { k: 'h', t: 'Solutions' },
        { k: 'p', lines: [
          'A solution of an equation in two variables is a pair of values, one for x and one for y, that makes it true.',
          'We write a solution as an ordered pair (x, y), with the value of x first.',
          'For 2x + 3y = 12, the pair (3, 2) is a solution, because 2 × 3 + 3 × 2 = 12.',
          'The pair (0, 4) is also a solution, because 2 × 0 + 3 × 4 = 12.',
          'A linear equation in two variables has infinitely many solutions.',
        ] },
        { k: 'ex', label: 'Example 4.1',
          q: ['Write 3x = 5y − 7 in the standard form and find a, b and c.'],
          sol: [
            'Bring every term to the left side: 3x − 5y + 7 = 0.',
            'Compare it with ax + by + c = 0.',
            'So a = 3, b = −5 and c = 7.',
          ] },
      ],
    },
    {
      sec: '4.2',
      title: 'Finding solutions',
      blocks: [
        { k: 'p', lines: [
          'To find a solution, choose any value for one variable and solve for the other.',
          'Choosing x = 0 or y = 0 often makes the working short.',
          'Take x + 2y = 10. If x = 0, then 2y = 10, so y = 5, and (0, 5) is a solution.',
          'If y = 0 instead, then x = 10, so (10, 0) is another solution.',
        ] },
        { k: 'h', t: 'Checking a pair' },
        { k: 'p', lines: [
          'To check whether a pair is a solution, put both values into the equation.',
          'If the left side equals the right side, the pair is a solution, and if not, it is not.',
          'For x + 2y = 10, the pair (4, 3) works, because 4 + 2 × 3 = 10.',
          'The pair (3, 4) does not work, because 3 + 2 × 4 = 11, not 10.',
          'So the order of the two numbers in a pair matters.',
        ] },
        { k: 'h', t: 'Writing y in terms of x' },
        { k: 'p', lines: [
          'Writing y in terms of x means rewriting the equation in the form y = something with x in it.',
          'From x + 2y = 10, we get 2y = 10 − x, so y = (10 − x) ÷ 2.',
          'Now every value of x gives its y at once, for example x = 2 gives y = 4.',
        ] },
        { k: 'ex', label: 'Example 4.2',
          q: ['Find two solutions of 4x + y = 9.'],
          sol: [
            'Put x = 0: 4 × 0 + y = 9, so y = 9, which gives (0, 9).',
            'Put x = 2: 4 × 2 + y = 9, so 8 + y = 9 and y = 1, which gives (2, 1).',
            'Check (2, 1): 4 × 2 + 1 = 9, so it is correct.',
          ] },
      ],
    },
    {
      sec: '4.3',
      title: 'Word problems',
      blocks: [
        { k: 'p', lines: [
          'Many everyday situations with two unknown amounts lead to a linear equation in two variables.',
          'First decide what each letter stands for, including its unit.',
          'Then turn the sentence into an equation, one piece at a time.',
        ] },
        { k: 'ex', label: 'Example 4.3',
          q: ['A notebook costs ₹40 and a pen costs ₹15. Arjun spends ₹200 in all. Write an equation and find one possible purchase.'],
          sol: [
            'Let x be the number of notebooks and y the number of pens.',
            'The notebooks cost 40x rupees and the pens cost 15y rupees.',
            'So the equation is 40x + 15y = 200.',
            'Try x = 2: 80 + 15y = 200, so 15y = 120 and y = 8.',
            'So 2 notebooks and 8 pens is one possible purchase.',
          ] },
        { k: 'p', lines: [
          'In word problems the letters often stand for counts, so only whole numbers that are 0 or more make sense.',
          'The equation itself still has infinitely many solutions, even if only a few of them fit the story.',
        ] },
        { k: 'exr', label: 'Exercise 4.1', items: [
          'Write 2x = −5y + 3 in the form ax + by + c = 0 and state a, b and c.',
          'Check whether (2, 3) is a solution of 3x + 2y = 12.',
          'Find k if x = 2, y = 1 is a solution of 2x + 3y = k.',
          'Find two solutions of x − 3y = 6.',
          'A taxi charges ₹30 for the first kilometre and ₹12 for each kilometre after that. Taking x as the distance in km and y as the fare in ₹, write a linear equation.',
        ] },
      ],
    },
  ],
};

// Turn a raw book into the shape the app uses: every line gets an id and knows its page.
export function loadBook(raw) {
  const prefix = raw.id === 'math' ? 'm' : raw.id === 'sci' ? 's' : 'u';
  const isMaths = raw.isMaths ?? raw.id === 'math';
  const lines = {};
  let n = 0;
  const mk = (t, page, extra = {}) => {
    const id = prefix + ++n;
    lines[id] = { id, t, page, ...extra };
    return id;
  };
  const pages = raw.pages.map((p, pi) => ({
    sec: p.sec || String(pi + 1),
    title: p.title || `Page ${pi + 1}`,
    blocks: p.blocks.map(b => {
      if (b.k === 'p') return { k: 'p', ids: b.lines.map(t => mk(t, pi)) };
      if (b.k === 'ex') return { k: 'ex', label: b.label, q: b.q.map(t => mk(t, pi, { ex: b.label })), sol: b.sol.map(t => mk(t, pi, { ex: b.label, sol: true })) };
      if (b.k === 'exr') return { k: 'exr', label: b.label, ids: b.items.map(t => mk(t, pi, { q: true })) };
      return { k: 'h', t: b.t };
    }),
  }));
  return { id: raw.id, subject: raw.subject, chapter: raw.chapter || '', title: raw.title, isMaths, own: !!raw.own, pages, lines };
}

// Make a book out of pasted text: blank lines split paragraphs, a line that starts with "#" is a heading,
// a line on its own with "---" starts a new page. Sentences become lines.
export function bookFromText({ id, title, subject, text }) {
  const pages = [];
  let page = { title: '', blocks: [] };
  const push = () => { if (page.blocks.length) pages.push(page); page = { title: '', blocks: [] }; };
  const paras = text.replace(/\r/g, '').split(/\n\s*\n|\n(?=#)|\n(?=---)/);
  for (let para of paras) {
    para = para.trim();
    if (!para) continue;
    if (/^---+$/.test(para)) { push(); continue; }
    if (para.startsWith('#')) {
      const t = para.replace(/^#+\s*/, '').split('\n')[0].slice(0, 80);
      if (!page.title) page.title = t; else page.blocks.push({ k: 'h', t });
      const rest = para.split('\n').slice(1).join(' ').trim();
      if (rest) page.blocks.push({ k: 'p', lines: splitSentences(rest) });
      continue;
    }
    page.blocks.push({ k: 'p', lines: splitSentences(para.replace(/\s*\n\s*/g, ' ')) });
    // Keep pages short enough to read and to send to the tutor.
    if (page.blocks.reduce((s, b) => s + (b.lines ? b.lines.length : 0), 0) > 18) push();
  }
  push();
  pages.forEach((p, i) => { p.sec = String(i + 1); if (!p.title) p.title = i ? `${title}, part ${i + 1}` : title; });
  const isMaths = /math/i.test(subject);
  return loadBook({ id, title, subject, chapter: 'Your book', pages, own: true, isMaths });
}

export function splitSentences(text) {
  const out = [];
  // Split after . ? ! followed by a space and a capital, digit or quote. Keep decimals and "e.g." whole.
  const re = /(?<!\b(?:e\.g|i\.e|etc|Mr|Mrs|Dr|vs|Fig|fig|No))([.?!])\s+(?=[A-Z0-9“"(‘'])/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    out.push(text.slice(last, m.index + 1).trim());
    last = m.index + m[0].length;
  }
  const tail = text.slice(last).trim();
  if (tail) out.push(tail);
  return out.filter(Boolean).map(s => s.slice(0, 600));
}

export const BOOKS = { sci: loadBook(SCIENCE), math: loadBook(MATHS) };

// The book as plain text with ids, for the tutor. Sends the open page and its neighbours only,
// to keep each request small (Groq's free tier has a per-minute token limit).
// `only` (a list of page indexes) sends exactly those pages instead.
export function bookText(book, pageIdx, spread = 1, only = null) {
  const out = [`BOOK: ${book.subject} · ${book.chapter ? book.chapter + ': ' : ''}${book.title}`];
  book.pages.forEach((p, i) => {
    if (only ? !only.includes(i) : Math.abs(i - pageIdx) > spread) return;
    out.push(`--- Page ${i + 1}: ${p.sec} ${p.title} ---`);
    for (const b of p.blocks) {
      if (b.k === 'h') out.push(`## ${b.t}`);
      else if (b.k === 'p') b.ids.forEach(id => out.push(`[${id}] ${book.lines[id].t}`));
      else if (b.k === 'ex') {
        out.push(`${b.label}:`);
        b.q.forEach(id => out.push(`[${id}] ${book.lines[id].t}`));
        out.push('Solution:');
        b.sol.forEach(id => out.push(`[${id}] ${book.lines[id].t}`));
      } else if (b.k === 'exr') {
        out.push(`${b.label}:`);
        b.ids.forEach(id => out.push(`[${id}] (question) ${book.lines[id].t}`));
      }
    }
  });
  return out.join('\n');
}

// Up to `max` pages spread evenly through the book (a different spread each time), so a whole-chapter
// request on a long uploaded book stays small enough for the AI.
export function samplePages(book, max = 5) {
  const n = book.pages.length;
  if (n <= max) return book.pages.map((_, i) => i);
  const step = n / max, off = Math.random() * step;
  return [...new Set(Array.from({ length: max }, (_, k) => Math.min(n - 1, Math.floor(off + k * step))))];
}
// Pages whose text mentions the most of the given words (for "quiz me on filtration").
export function pagesAbout(book, words, max = 4) {
  const ws = words.map(w => w.toLowerCase()).filter(w => w.length > 3);
  if (!ws.length) return [];
  const score = book.pages.map((p, i) => {
    const t = (p.title + ' ' + p.blocks.map(b => b.t || [...(b.ids || []), ...(b.q || []), ...(b.sol || [])].map(id => book.lines[id].t).join(' ')).join(' ')).toLowerCase();
    return { i, s: ws.reduce((a, w) => a + (t.split(w).length - 1), 0) };
  }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  return score.slice(0, max).map(x => x.i).sort((a, b) => a - b);
}
