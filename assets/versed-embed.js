/*
 * Versed embed: a public Versed book read aloud inside any web page.
 *
 *   <div data-versed-src="essay.versed.json" data-versed-size="medium"></div>
 *   <script src="versed-embed.js" defer></script>
 *
 * Attributes on the element
 *   data-versed-src      a file baked by tools/versed_embed_bake.py (words, timings, audio addresses)
 *   data-versed-book     a public book id, read live from the Versed API when no file is given
 *                        (works only on sites the API allows; versed.page today)
 *   data-versed-voice    with data-versed-book: the voice_model_id of the narration to play (default voice if absent)
 *   data-versed-companion  a BookCompanion file (the shape in src/lib/companion/companion.ts): stops in the text
 *                        where the reader says what they think before the prepared notes are shown
 *   data-versed-size     small (one sentence at a time), medium (a scrolling window) or big (whole text, the default)
 *   data-versed-summary  a short overview shown above the text (or "summary" in the baked file)
 *   data-versed-slug     the public reader slug, for the Continue in Versed link
 *   data-versed-text     address of the full text, handed to the visitor's AI
 *   data-versed-inbox    address that receives marks as JSON (POST, text/plain body); without it
 *                        marks stay in the visitor's browser
 *   data-versed-marks    address of other readers' marks (GET, JSON list); defaults to the inbox + ?book=<id>
 *
 * A baked file may have no audio (a Throughline piece, read silently): then there is no Listen button, and
 * when the file carries "link" the last button opens that address instead of Versed.
 *
 * A mark is { kind: confused|interesting|idea|pushback, sentence, sentence_end, page, passage,
 * text, note?, name? }. The embed keeps no account and sets no cookie, and sends nothing
 * anywhere unless data-versed-inbox is set.
 *
 * The page it sits in can listen: the element fires versed:sentence, versed:ask,
 * versed:return and versed:mark, each with { index, text, page, passage } (and kind for a mark).
 */
(function () {
  'use strict';
  if (window.VersedEmbed) return;

  var ORIGIN = 'https://www.versed.page';
  var AIS = { claude: ['Claude', 'https://claude.ai/new?q='], chatgpt: ['ChatGPT', 'https://chatgpt.com/?q='] };
  var MODES = {
    talk: ['Talk it through', 'Before you explain anything, ask me what I think this sentence is saying, and wait for my answer. Then talk it through with me, one short turn at a time.'],
    plain: ['Explain it plainly', 'Explain this sentence in plain words, in three or four sentences, as if to a curious friend. Then ask me one question to see what I make of it.'],
    push: ['Push back on it', 'First ask me what I find convincing here. Then give me the strongest objection to it, and ask what I think before you give your own view.'],
    quiz: ['Quiz me', 'Ask me one question that checks whether I understood this sentence in its paragraph. Wait for my answer, then tell me what I got right and what I missed.']
  };
  // kind: [button label, needs the reader's own words first, prompt for those words]
  var KINDS = {
    confused: ['Confused', false, 'What lost you? (optional)'],
    interesting: ['Interesting', false, 'What caught you? (optional)'],
    idea: ['I have an idea', true, 'Your idea, in a line or two'],
    pushback: ['I disagree', true, 'What do you think instead?']
  };
  var SIZES = ['small', 'medium', 'big'];

  var CSS = [
    ':host{display:block;font:inherit;color:inherit;--a:var(--versed-accent,#c2560a);--bar:var(--versed-bar-bg,#17201b);--bar-ink:var(--versed-bar-ink,#f2f5f1);',
    '--k-confused:var(--a);--k-interesting:#b58900;--k-idea:#2f7d6b;--k-pushback:#7a4fc9}',
    '*{box-sizing:border-box}',
    '.wrap{max-width:68ch}',
    '.sum{margin:0 0 1em;padding:.8em 1em;border-inline-start:3px solid var(--a);background:color-mix(in srgb,currentColor 5%,transparent);border-radius:0 10px 10px 0}',
    '.map{position:relative;height:14px;margin:0 0 1em;border-radius:7px;background:color-mix(in srgb,currentColor 8%,transparent);cursor:pointer}',
    '.map i{position:absolute;top:2px;bottom:2px;width:4px;margin-left:-2px;border-radius:2px;background:var(--c)}',
    '.key{display:flex;flex-wrap:wrap;gap:4px 14px;margin:-.4em 0 1em;font-size:.8em;opacity:.8}','.key span::before{content:"";display:inline-block;width:.7em;height:.7em;border-radius:50%;background:var(--c);margin-inline-end:.4em}','.map b{position:absolute;top:-2px;bottom:-2px;width:2px;margin-left:-1px;background:currentColor;border-radius:1px}',
    '.text{line-height:1.7}',
    '.text p,.text h2,.text h3{margin:0 0 1.1em}',
    '.text h2{font-size:1.35em;line-height:1.25}.text h3{font-size:1.15em;line-height:1.3}',
    '.s{cursor:pointer;border-radius:4px;padding:.12em 0;-webkit-box-decoration-break:clone;box-decoration-break:clone}',
    '.s:hover{background:color-mix(in srgb,currentColor 6%,transparent)}',
    '.s.cur{background:color-mix(in srgb,var(--a) 10%,transparent)}',
    '.s.sel{background:color-mix(in srgb,var(--a) 22%,transparent)}',
    '.s.m-confused{text-decoration:underline wavy var(--k-confused);text-underline-offset:.3em}',
    '.s.m-interesting{background:color-mix(in srgb,var(--k-interesting) 22%,transparent)}',
    '.s.m-idea{text-decoration:underline dotted var(--k-idea);text-decoration-thickness:2px;text-underline-offset:.3em}',
    '.s.m-pushback{text-decoration:underline double var(--k-pushback);text-underline-offset:.3em}',
    '.n{font-size:.72em;vertical-align:super;line-height:0;margin-inline:.15em;padding:.1em .45em;border-radius:999px;background:color-mix(in srgb,currentColor 12%,transparent);cursor:pointer;font-weight:600}',
    '.w.on{background:color-mix(in srgb,var(--a) 32%,transparent);border-radius:3px;box-shadow:0 0 0 2px color-mix(in srgb,var(--a) 32%,transparent)}',
    // sizes
    '.small .text{font-size:1.08em;line-height:1.6;min-height:7.5em}',
    '.small .text .s:not(.cur):not(.near),.small .text p:not(:has(.cur,.near)),.small .text h2:not(:has(.cur,.near)),.small .text h3:not(:has(.cur,.near)),.small .n{display:none}','.small .s.near{opacity:.55}','.small .text p:has(.cur,.near),.small .text h2:has(.cur,.near),.small .text h3:has(.cur,.near){display:inline}',
    '.small .text p,.small .text h2,.small .text h3{margin:0;font-size:1em;font-weight:inherit}',
    '.small .s{cursor:pointer}',
    '.medium .text{max-height:19em;overflow:auto;padding-inline-end:.6em;overscroll-behavior:contain}',
    '.dock{position:sticky;bottom:12px;z-index:5;margin-top:1.2em;background:var(--bar);color:var(--bar-ink);border-radius:18px;padding:10px 12px;box-shadow:0 8px 30px rgba(0,0,0,.22);font-size:.92em;line-height:1.35}',
    '.small .dock,.medium .dock{position:static}',
    '.row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
    '.grow{flex:1 1 auto}',
    'button,a.b{font:inherit;color:inherit;background:transparent;border:1px solid color-mix(in srgb,var(--bar-ink) 28%,transparent);border-radius:999px;padding:7px 13px;cursor:pointer;text-decoration:none;white-space:nowrap;min-height:38px;display:inline-flex;align-items:center}',
    'button:hover,a.b:hover{border-color:var(--bar-ink)}',
    'button:focus-visible,a.b:focus-visible,textarea:focus-visible,input:focus-visible{outline:2px solid var(--a);outline-offset:2px}',
    'button.play{background:var(--a);border-color:var(--a);color:#fff;min-width:84px;justify-content:center;font-weight:600}',
    'button[aria-pressed="true"]{background:var(--bar-ink);color:var(--bar);border-color:var(--bar-ink)}',
    'button.sq{padding:7px 10px}','button.link{border-color:transparent;text-decoration:underline;opacity:.8;padding-inline:6px}',
    'button.k::before{content:"";width:.7em;height:.7em;border-radius:50%;background:var(--c);margin-inline-end:.5em}',
    '.panel{margin-top:10px;padding-top:10px;border-top:1px solid color-mix(in srgb,var(--bar-ink) 18%,transparent);display:grid;gap:8px}',
    '.panel[hidden],[hidden]{display:none!important}',
    '.q{margin:0;opacity:.8;font-style:italic;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
    '.small-t{margin:0;opacity:.75;font-size:.9em}',
    '.status{margin:0;font-weight:600}',
    '.others{margin:0;padding:0;list-style:none;display:grid;gap:6px;max-height:11em;overflow:auto}',
    '.others li::before{content:"";display:inline-block;width:.65em;height:.65em;border-radius:50%;background:var(--c);margin-inline-end:.5em}',
    'textarea,input{font:inherit;width:100%;padding:8px 10px;border-radius:10px;border:1px solid color-mix(in srgb,var(--bar-ink) 28%,transparent);background:color-mix(in srgb,var(--bar-ink) 8%,transparent);color:inherit}',
    'textarea{min-height:3.4em;resize:vertical}',
    '.msg{padding:1em 0;opacity:.75}',
    '.stop,.cov{display:none}',
    '.comp .cov{display:block;margin:-.4em 0 1em;font-size:.85em;opacity:.75}',
    '.comp:not(.small) .stop{display:inline-block;font-size:.72em;font-weight:600;margin-inline:.4em;padding:.15em .7em;border-radius:999px;background:var(--a);color:#fff;cursor:pointer;vertical-align:.1em}',
    '.stop.done{background:color-mix(in srgb,currentColor 14%,transparent);color:inherit}',
    '.notes{margin:0;padding:0;list-style:none;display:grid;gap:10px;max-height:14em;overflow:auto}',
    '.notes b{display:block;font-size:.82em;opacity:.75;font-weight:600;margin-bottom:.15em}',
    '.mineq{margin:0;padding:.5em .8em;border-inline-start:3px solid var(--a);background:color-mix(in srgb,var(--bar-ink) 8%,transparent);border-radius:0 8px 8px 0}',
    '.sm{display:none}',
    '@media (max-width:560px){.dock{border-radius:14px;padding:8px}.hide-s,.grow,.lg{display:none}.sm{display:inline}.row{gap:6px}button,a.b{padding:6px 11px}button.play{min-width:76px}}',
    '@media (prefers-reduced-motion:no-preference){.w{transition:background .08s}}'
  ].join('');

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function btn(cls, text) { var b = el('button', cls, text); b.type = 'button'; return b; }
  function two(node, long, short) {   // full label on a wide screen, short one on a phone
    node.setAttribute('aria-label', long);
    node.appendChild(el('span', 'lg', long)); node.appendChild(el('span', 'sm', short));
    return node;
  }

  function store(key, value) {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(key) || 'null');
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* private mode: marks last for this visit only */ }
    return null;
  }

  // The same shape tools/versed_embed_bake.py writes, built from one /api/page-data answer.
  function compactPage(pageNumber, payload) {
    var reader = payload.reader || {}, audio = reader.audio || {}, blocks = [];
    (reader.blocks || []).forEach(function (block) {
      var words = [];
      (block.spans || []).forEach(function (span) {
        if (span.decorative) return;
        (span.words || []).forEach(function (word) {
          if (word.display === false || word.decorative) return;
          var t = word.timing || {};
          words.push([word.text || '', t.start_ms, t.end_ms]);
        });
      });
      if (words.length) blocks.push({ id: block.id, seq: block.sequence, type: block.block_type || 'paragraph', level: block.block_type === 'heading' ? block.heading_level : null, words: words });
    });
    return blocks.length ? { page: pageNumber, audio: audio.audio_url, ms: audio.duration_ms, blocks: blocks } : null;
  }

  function loadLive(bookId, opts) {
    var pages = [];
    function next(n) {
      return fetch(ORIGIN + '/api/page-data?book_id=' + encodeURIComponent(bookId) + '&page_number=' + n + (opts.voice ? '&voice_model_id=' + encodeURIComponent(opts.voice) : ''))
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (payload) {
          var page = payload && compactPage(n, payload);
          if (!page || n > 400) return pages;
          pages.push(page);
          return next(n + 1);
        });
    }
    return next(1).then(function () {
      if (!pages.length) throw new Error('no public pages');
      return { book_id: bookId, slug: opts.slug, title: opts.title || '', author: opts.author || '', pages: pages };
    });
  }

  function mount(host) {
    if (host.__versed) return;
    host.__versed = true;
    var data = host.dataset;
    var root = host.attachShadow({ mode: 'open' });
    root.appendChild(el('style', null, CSS));
    var msg = el('p', 'msg', 'Loading the reader…');
    root.appendChild(msg);

    var load = data.versedSrc
      ? fetch(data.versedSrc).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      : loadLive(data.versedBook, { voice: data.versedVoice, slug: data.versedSlug, title: data.versedTitle, author: data.versedAuthor });

    load.then(function (book) { msg.remove(); build(host, root, book); }).catch(function () {
      msg.textContent = '';
      msg.appendChild(document.createTextNode('The reader could not load here. '));
      var link = el('a', null, 'Open it in Versed');
      link.href = data.versedSlug ? ORIGIN + '/read/' + data.versedSlug : ORIGIN;
      msg.appendChild(link);
    });
  }

  function build(host, root, book) {
    var data = host.dataset;
    var slug = data.versedSlug || book.slug;
    var key = 'versed-embed:' + (book.book_id || slug || data.versedSrc);
    var saved = store(key) || {};
    var mine = saved.marks || [], notes = saved.notes || {}, others = [];
    Object.keys(saved.confused || {}).forEach(function (i) { mine.push({ kind: 'confused', sentence: +i, sentence_end: +i }); });   // first version's shape
    var sentences = [], pageWords = [];   // pageWords[pageIdx] = timed words in order
    var companion = null, compOn = false, units = [], unitAt = {}, progress = saved.units || {}, openUnit = null, resumeAt = -1;
    var cur = -1, onWord = null, away = null, mode = 'talk', lastScroll = 0, raf = 0, sel = null, kind = null;
    var audio = new Audio(); audio.preload = 'none';
    var loadedPage = -1;
    var home = SIZES.indexOf(data.versedSize) >= 0 ? data.versedSize : 'big', size = home;

    var wrap = el('div', 'wrap ' + size);
    root.appendChild(wrap);
    var summary = data.versedSummary || book.summary;
    if (summary) wrap.appendChild(el('p', 'sum', summary));
    var cov = el('p', 'cov'); wrap.appendChild(cov);
    var map = el('div', 'map'); map.setAttribute('aria-hidden', 'true'); map.title = 'Where readers left marks';
    wrap.appendChild(map);
    var legend = el('div', 'key');
    Object.keys(KINDS).forEach(function (id) { var k = el('span', null, KINDS[id][0]); k.style.setProperty('--c', 'var(--k-' + id + ')'); legend.appendChild(k); });
    wrap.appendChild(legend);

    // ---- text -------------------------------------------------------------
    var text = el('div', 'text');
    book.pages.forEach(function (page, pageIdx) {
      pageWords[pageIdx] = [];
      page.blocks.forEach(function (block) {
        var heading = block.type === 'heading' || block.level;
        var p = el(heading ? (block.level && block.level > 1 ? 'h3' : 'h2') : 'p');
        p.dir = 'auto';
        var sent = null;
        block.words.forEach(function (w, n) {
          if (!sent) {
            sent = { i: sentences.length, pageIdx: pageIdx, page: page.page, seq: block.seq, bid: block.id, block: p, el: el('span', 's'), words: [], start: null };
            sent.el.dataset.i = sent.i;
            sentences.push(sent);
            p.appendChild(sent.el);
          }
          var span = el('span', 'w', w[0]);
          var word = { el: span, s: w[1], e: w[2], sent: sent.i };
          sent.words.push(word);
          sent.el.appendChild(span);
          if (w[1] != null) { pageWords[pageIdx].push(word); if (sent.start == null) sent.start = w[1]; }
          var last = n === block.words.length - 1;
          var ends = !heading && sent.words.length >= 3 && /[.!?…؟۔]["'”’)\]]*$/.test(w[0]);
          if (!last) (ends ? p : sent.el).appendChild(document.createTextNode(' '));
          if (ends) sent = null;
        });
        text.appendChild(p);
      });
    });
    sentences.forEach(function (s) { s.text = s.words.map(function (w) { return w.el.textContent; }).join(' '); });
    wrap.appendChild(text);

    // ---- dock -------------------------------------------------------------
    var dock = el('div', 'dock');
    var row = el('div', 'row');
    var play = btn('play', 'Listen');
    var back = btn('sq', '‹'); back.setAttribute('aria-label', 'Previous sentence');
    var fwd = btn('sq', '›'); fwd.setAttribute('aria-label', 'Next sentence');
    var speed = btn('sq hide-s', '1×'); speed.setAttribute('aria-label', 'Reading speed');
    var grow = btn('sq', ''); grow.setAttribute('aria-label', 'Show more or less of the text');
    var askBtn = two(btn(), 'Ask an AI', 'Ask'); askBtn.setAttribute('aria-expanded', 'false');
    var markBtn = btn(null, 'Mark'); markBtn.setAttribute('aria-label', 'Mark this sentence'); markBtn.setAttribute('aria-expanded', 'false');
    var compBtn = btn(null, 'Companion'); compBtn.hidden = true; compBtn.setAttribute('aria-pressed', 'false'); compBtn.title = 'Stop at each passage and say what you think before seeing the notes';
    var open = el('a', 'b', 'Versed ↗'); open.target = '_blank'; open.rel = 'noopener'; open.setAttribute('aria-label', 'Continue in Versed'); open.title = 'Continue in Versed';
    [play, back, fwd, speed, grow, el('span', 'grow'), compBtn, askBtn, markBtn, open].forEach(function (n) { row.appendChild(n); });
    dock.appendChild(row);
    var silent = !book.pages.some(function (p) { return p.audio; });
    if (silent) play.hidden = speed.hidden = true;   // text only
    if (book.link) {
      open.textContent = '';
      two(open, 'Open the full piece', 'Open ↗');
    }

    function panel(children) { var p = el('div', 'panel'); p.hidden = true; children.forEach(function (c) { p.appendChild(c); }); dock.appendChild(p); return p; }

    var quote = el('p', 'q');
    var modeRow = el('div', 'row'); modeRow.setAttribute('role', 'group'); modeRow.setAttribute('aria-label', 'How do you want to look at it?');
    Object.keys(MODES).forEach(function (id) {
      var b = btn(null, MODES[id][0]); b.dataset.mode = id; b.setAttribute('aria-pressed', id === mode ? 'true' : 'false');
      modeRow.appendChild(b);
    });
    var aiRow = el('div', 'row');
    Object.keys(AIS).forEach(function (id) { var b = btn(id === 'claude' ? 'play' : null, 'Ask ' + AIS[id][0]); b.dataset.ai = id; aiRow.appendChild(b); });
    var ways = btn('link', 'Other ways to ask'); ways.setAttribute('aria-expanded', 'false');
    aiRow.appendChild(ways);
    modeRow.hidden = true;
    ways.addEventListener('click', function () { modeRow.hidden = !modeRow.hidden; ways.setAttribute('aria-expanded', modeRow.hidden ? 'false' : 'true'); });
    var askPanel = panel([aiRow, modeRow, el('p', 'small-t', 'Opens your own AI on this sentence, in a new tab. The reader waits for you here.')]);

    var note = el('textarea'); note.setAttribute('aria-label', 'What did you find?'); note.placeholder = 'A line for yourself, if you like';
    var carry = btn('play', 'Carry on');
    var backRow = el('div', 'row'); backRow.appendChild(carry);
    var backPanel = panel([el('p', 'status', 'Welcome back. What did you find?'), note, backRow, el('p', 'small-t', 'Your note stays in this browser, beside the sentence.')]);

    // mark panel: pick a kind; ideas and disagreements ask for the reader's own words first
    var markQuote = el('p', 'q');
    var kindRow = el('div', 'row'); kindRow.setAttribute('role', 'group'); kindRow.setAttribute('aria-label', 'What kind of mark?');
    Object.keys(KINDS).forEach(function (id) {
      var b = btn('k', KINDS[id][0]); b.dataset.kind = id; b.style.setProperty('--c', 'var(--k-' + id + ')'); b.setAttribute('aria-pressed', 'false');
      kindRow.appendChild(b);
    });
    var say2 = el('textarea'); say2.setAttribute('aria-label', 'Your words');
    var who = el('input'); who.type = 'text'; who.maxLength = 60; who.placeholder = 'Your name, if you want credit (optional)'; who.setAttribute('aria-label', 'Your name, optional');
    who.value = store('versed-embed:name') || '';
    var Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    var speak = btn(null, 'Speak it'); speak.hidden = !Speech;
    var saveMark = btn('play', 'Save mark');
    var unmark = btn(null, 'Remove my marks here'); unmark.hidden = true;
    var markRow = el('div', 'row'); [saveMark, speak, unmark].forEach(function (n) { markRow.appendChild(n); });
    var write = el('div'); write.style.display = 'grid'; write.style.gap = '8px'; write.hidden = true;
    [say2, who, markRow].forEach(function (n) { write.appendChild(n); });
    var markInfo = el('p', 'small-t', data.versedInbox
      ? 'Marks go to the author and show on the map, with your name only if you give one.'
      : 'Marks stay in this browser for now.');
    var speakInfo = el('p', 'small-t', 'Speaking uses your browser’s own dictation. In Chrome and Safari the audio goes to Google or Apple to be turned into text.'); speakInfo.hidden = true;
    var markPanel = panel([markQuote, kindRow, write, speakInfo, markInfo]);

    var seeTitle = el('p', 'status'), seeList = el('ul', 'others');
    var seePanel = panel([seeTitle, seeList]);

    // companion stop: the question, the reader's own words, and only then the labelled notes
    var uPrompt = el('p', 'status'), uMine = el('p', 'mineq'), uText = el('textarea'); uText.setAttribute('aria-label', 'What you think'); uText.placeholder = 'In your own words';
    var uSay = btn('play', 'That\u2019s my answer'), uSpeak = btn(null, 'Speak it'), uSkip = btn('link', 'Skip'); uSpeak.hidden = !Speech;
    var uWriteRow = el('div', 'row'); [uSay, uSpeak, uSkip].forEach(function (n) { uWriteRow.appendChild(n); });
    var uWrite = el('div'); uWrite.style.display = 'grid'; uWrite.style.gap = '8px'; [uText, uWriteRow].forEach(function (n) { uWrite.appendChild(n); });
    var uNotes = el('ul', 'notes'), uCheckQ = el('p', 'status'), uCheckBtn = btn(null, 'Show the answer'), uCheckA = el('p', 'mineq');
    var uGo = btn('play', 'Carry on');
    var uAfter = el('div'); uAfter.style.display = 'grid'; uAfter.style.gap = '8px'; [uNotes, uCheckQ, uCheckBtn, uCheckA, el('div', 'row')].forEach(function (n) { uAfter.appendChild(n); });
    uAfter.lastChild.appendChild(uGo);
    var unitPanel = panel([uPrompt, uMine, uWrite, uAfter]);

    var status = el('p', 'small-t'); status.setAttribute('role', 'status'); status.hidden = true; status.style.marginTop = '8px';
    dock.appendChild(status);
    wrap.appendChild(dock);

    // ---- helpers ----------------------------------------------------------
    function emit(name, s, extra) {
      var detail = { index: s.i, text: s.text, page: s.page, passage: s.seq };
      if (extra) Object.keys(extra).forEach(function (k) { detail[k] = extra[k]; });
      host.dispatchEvent(new CustomEvent('versed:' + name, { bubbles: true, detail: detail }));
    }
    function save() { store(key, { at: cur, marks: mine, notes: notes, units: progress, cv: companion ? companion.version : saved.cv }); }
    function say(textValue) { status.textContent = textValue; status.hidden = !textValue; }
    function playable(i) { var s = sentences[i]; return s && s.start != null && book.pages[s.pageIdx].audio; }
    function seek(from, step) { for (var i = from; i >= 0 && i < sentences.length; i += step) if (playable(i)) return i; return -1; }
    function range() { return sel || { a: Math.max(cur, 0), b: Math.max(cur, 0) }; }
    function rangeText(r) { return sentences.slice(r.a, r.b + 1).map(function (s) { return s.text; }).join(' '); }
    function clean(m) { m.sentence = Math.max(0, Math.min(sentences.length - 1, m.sentence | 0)); m.sentence_end = Math.max(m.sentence, Math.min(sentences.length - 1, m.sentence_end == null ? m.sentence : m.sentence_end | 0)); return KINDS[m.kind] ? m : null; }

    function setSize(next) {
      wrap.classList.remove(size); size = next; wrap.classList.add(size);
      grow.textContent = size === 'big' ? 'Less' : 'Full text';
    }

    // Redraw every mark: underlines on sentences, a count where other readers marked, ticks on the map.
    function paint() {
      var n = sentences.length, counts = {};
      sentences.forEach(function (s) { s.el.className = 's' + (s.i === cur ? ' cur' : '') + (Math.abs(s.i - cur) === 1 ? ' near' : '') + (sel && s.i >= sel.a && s.i <= sel.b ? ' sel' : '') + (notes[s.i] ? ' noted' : ''); });
      Array.prototype.forEach.call(text.querySelectorAll('.n'), function (x) { x.remove(); });
      map.textContent = '';
      mine.concat(others).forEach(function (m, idx) {
        for (var i = m.sentence; i <= m.sentence_end; i++) sentences[i].el.classList.add('m-' + m.kind);
        if (idx >= mine.length) counts[m.sentence_end] = (counts[m.sentence_end] || 0) + 1;
        var tick = el('i'); tick.style.left = (n > 1 ? m.sentence / (n - 1) * 100 : 0) + '%'; tick.style.setProperty('--c', 'var(--k-' + m.kind + ')'); tick.dataset.i = m.sentence; tick.title = KINDS[m.kind][0];
        map.appendChild(tick);
      });
      Object.keys(counts).forEach(function (i) {
        var badge = el('span', 'n', counts[i]); badge.dataset.see = i; badge.title = counts[i] + ' other reader' + (counts[i] > 1 ? 's' : '') + ' marked this';
        sentences[i].el.after(badge);
      });
      var here = el('b'); here.style.left = (n > 1 && cur > 0 ? cur / (n - 1) * 100 : 0) + '%'; map.appendChild(here);
    }

    function setCurrent(i, quiet) {
      if (i === cur || !sentences[i]) return;
      [cur - 1, cur, cur + 1].forEach(function (n) { if (sentences[n]) sentences[n].el.classList.remove('cur', 'near'); });
      cur = i;
      [i - 1, i + 1].forEach(function (n) { if (sentences[n]) sentences[n].el.classList.add('near'); });
      var s = sentences[i];
      s.el.classList.add('cur');
      quote.textContent = s.text;
      var here = map.querySelector('b'); if (here) here.style.left = (sentences.length > 1 ? i / (sentences.length - 1) * 100 : 0) + '%';
      open.href = book.link ? book.link : slug
        ? ORIGIN + '/read/' + slug + '/' + s.page + '?passage=' + s.seq
        : ORIGIN + '/listen?bookId=' + book.book_id + '&page=' + s.page + '&passage=' + s.seq;
      if (!quiet) { save(); emit('sentence', s); }
    }

    function follow(s) {
      if (size === 'small' || Date.now() - lastScroll < 4000) return;
      var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (size === 'medium') {   // scroll the window, never the page
        var top = s.el.offsetTop - text.offsetTop - text.clientHeight / 3;
        text.scrollTo({ top: top, behavior: calm ? 'auto' : 'smooth' });
        return;
      }
      var r = s.el.getBoundingClientRect(), h = window.innerHeight;
      if (r.top < h * 0.12 || r.bottom > h * 0.7) s.el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    }

    function tick() {
      raf = 0;
      if (audio.paused) return;
      var words = pageWords[loadedPage] || [], t = audio.currentTime * 1000, lo = 0, hi = words.length - 1, hit = -1;
      while (lo <= hi) { var mid = (lo + hi) >> 1; if (words[mid].s <= t) { hit = mid; lo = mid + 1; } else hi = mid - 1; }
      var word = hit >= 0 ? words[hit] : null;
      if (word !== onWord) {
        if (onWord) onWord.el.classList.remove('on');
        onWord = word;
        if (word) {
          word.el.classList.add('on');
          if (word.sent !== cur) {
            var due = compOn && word.sent === cur + 1 ? unitAt[cur] : null;
            if (due && prog(due).phase !== 'revealed') {   // the passage is over: stop and ask before reading on
              audio.pause(); word.el.classList.remove('on'); onWord = null; resumeAt = word.sent; showUnit(due); return;
            }
            setCurrent(word.sent); follow(sentences[word.sent]);
          }
        }
      }
      raf = requestAnimationFrame(tick);
    }

    function start(i) {
      if (silent) { if (sentences[i]) { setCurrent(i); follow(sentences[i]); } return; }   // text only: tapping picks the sentence
      i = seek(i, 1);
      if (i < 0) { say('There is no audio for this part yet.'); return; }
      var s = sentences[i], at = s.start / 1000;
      setCurrent(i);
      say('');
      if (loadedPage !== s.pageIdx) {
        loadedPage = s.pageIdx;
        audio.src = book.pages[s.pageIdx].audio;
        audio.addEventListener('loadedmetadata', function () { audio.currentTime = at; }, { once: true });
      } else audio.currentTime = at;
      // play() is called inside the tap itself; browsers refuse audio started later.
      var p = audio.play();
      if (p && p.catch) p.catch(function (err) { if (err && err.name === 'NotAllowedError') say('Tap Listen to start the audio.'); });
    }

    function closePanels() {
      [askPanel, backPanel, markPanel, seePanel, unitPanel].forEach(function (p) { p.hidden = true; });
      askBtn.setAttribute('aria-expanded', 'false'); markBtn.setAttribute('aria-expanded', 'false');
    }
    function clearSel() { if (sel) { sel = null; paint(); } }

    // ---- playing ----------------------------------------------------------
    audio.addEventListener('play', function () { play.textContent = 'Pause'; window.dispatchEvent(new CustomEvent('versed-embed:playing', { detail: audio })); if (!raf) raf = requestAnimationFrame(tick); });
    window.addEventListener('versed-embed:playing', function (e) { if (e.detail !== audio) audio.pause(); });   // one reader speaks at a time
    audio.addEventListener('pause', function () { play.textContent = 'Listen'; });
    audio.addEventListener('ended', function () {
      var next = -1;
      for (var i = 0; i < sentences.length; i++) if (sentences[i].pageIdx > loadedPage && playable(i)) { next = i; break; }
      var due = compOn ? unitAt[cur] : null;
      if (due && prog(due).phase !== 'revealed') { resumeAt = next; showUnit(due); return; }
      if (next >= 0) start(next); else { if (onWord) onWord.el.classList.remove('on'); onWord = null; }
    });
    audio.addEventListener('error', function () { if (audio.src) say('The audio did not load. You can still read, or open it in Versed.'); });

    play.addEventListener('click', function () {
      closePanels(); clearSel();
      if (!audio.paused) { audio.pause(); return; }
      if (loadedPage >= 0 && sentences[cur] && sentences[cur].pageIdx === loadedPage && audio.currentTime > 0 && !audio.ended) audio.play();
      else start(cur < 0 ? 0 : cur);
    });
    function step(dir) {
      var i = silent ? (sentences[(cur < 0 ? 0 : cur) + dir] ? (cur < 0 ? 0 : cur) + dir : -1) : seek((cur < 0 ? 0 : cur) + dir, dir);
      if (i < 0) return;
      if (audio.paused) { setCurrent(i); loadedPage = -1; follow(sentences[i]); } else start(i);
    }
    back.addEventListener('click', function () { step(-1); });
    fwd.addEventListener('click', function () { step(1); });
    var rates = [1, 1.25, 1.5, 0.85], rate = 0;
    speed.addEventListener('click', function () { rate = (rate + 1) % rates.length; audio.playbackRate = audio.defaultPlaybackRate = rates[rate]; speed.textContent = rates[rate] + '×'; });
    grow.addEventListener('click', function () { setSize(size === 'big' ? (home === 'big' ? 'medium' : home) : 'big'); if (sentences[cur]) follow(sentences[cur]); });

    // ---- tapping and highlighting the text ----------------------------------
    var down = null;
    text.addEventListener('pointerdown', function (e) {
      var t = e.target.closest && e.target.closest('.s');
      down = t ? { i: +t.dataset.i, x: e.clientX, y: e.clientY } : null;
    });
    text.addEventListener('pointerup', function (e) {
      var chip = e.target.closest && e.target.closest('.stop');
      if (chip) { audio.pause(); resumeAt = -1; showUnit(units[+chip.dataset.u]); down = null; return; }
      var badge = e.target.closest && e.target.closest('.n');
      if (badge) { see(+badge.dataset.see); down = null; return; }
      var t = e.target.closest && e.target.closest('.s');
      if (!t || !down) { down = null; return; }
      var up = +t.dataset.i, moved = Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 8;
      if (moved || up !== down.i) {            // a drag across text is a highlight
        sel = { a: Math.min(up, down.i), b: Math.max(up, down.i) };
        paint();
        openMark();
      } else {           // a plain tap starts reading there
        closePanels(); clearSel();
        start(up);
      }
      down = null;
    });
    map.addEventListener('click', function (e) {
      var r = map.getBoundingClientRect();
      var i = e.target.dataset && e.target.dataset.i != null ? +e.target.dataset.i : Math.round((e.clientX - r.left) / r.width * (sentences.length - 1));
      if (!sentences[i]) return;
      if (audio.paused) { setCurrent(i); loadedPage = -1; } else start(i);
      lastScroll = 0; follow(sentences[i]);
    });

    // ---- ask, and coming back -----------------------------------------------
    askBtn.addEventListener('click', function () {
      if (cur < 0) setCurrent(0);
      var show = askPanel.hidden;
      closePanels(); say('');
      askPanel.hidden = !show;
      askBtn.setAttribute('aria-expanded', show ? 'true' : 'false');
    });
    modeRow.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mode]'); if (!b) return;
      mode = b.dataset.mode;
      Array.prototype.forEach.call(modeRow.children, function (n) { n.setAttribute('aria-pressed', n === b ? 'true' : 'false'); });
    });
    aiRow.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ai]'); if (!b) return;
      var s = sentences[cur], para = s.block.textContent.slice(0, 1200);
      var q = 'I am reading "' + book.title + '"' + (book.author ? ' by ' + book.author : '') + ' and I stopped at this sentence:\n\n"' + s.text + '"'
        + (para.length > s.text.length + 20 ? '\n\nThe paragraph it sits in: "' + para + '"' : '')
        + (data.versedText ? '\n\nThe full text is at ' + data.versedText + ' if you can open it.' : '')
        + '\n\n' + MODES[mode][1]
        + '\n\nBe honest about where the argument is weak, and never make up quotes.';
      audio.pause();
      away = { i: cur };
      emit('ask', s);
      window.open(AIS[b.dataset.ai][1] + encodeURIComponent(q), '_blank', 'noopener');
      closePanels();
      say('Paused here while you ask. Come back when you are ready.');
    });
    document.addEventListener('visibilitychange', function () {
      if (!away || document.visibilityState !== 'visible') return;
      closePanels(); say('');
      note.value = notes[away.i] || '';
      backPanel.hidden = false;
      emit('return', sentences[away.i]);
    });
    carry.addEventListener('click', function () {
      if (!away) return;
      var i = away.i, value = note.value.trim().slice(0, 1000);
      if (value) { notes[i] = value; sentences[i].el.title = value; }
      away = null;
      save(); closePanels();
      var from = seek(Math.max(0, i - 1), 1);   // back up one sentence, so the thread is easy to pick up
      start(from < 0 ? i : from);
    });

    // ---- marks ----------------------------------------------------------------
    function openMark() {
      if (cur < 0) setCurrent(0);
      var r = range();
      closePanels(); say('');
      kind = null; write.hidden = true; speakInfo.hidden = true; say2.value = '';
      Array.prototype.forEach.call(kindRow.children, function (n) { n.setAttribute('aria-pressed', 'false'); });
      markQuote.textContent = rangeText(r);
      unmark.hidden = !mine.some(function (m) { return m.sentence <= r.b && m.sentence_end >= r.a; });
      if (!unmark.hidden) write.hidden = false, say2.hidden = who.hidden = saveMark.hidden = speak.hidden = true;
      markPanel.hidden = false;
      markBtn.setAttribute('aria-expanded', 'true');
    }
    function commit() {
      var r = range(), first = sentences[r.a], words = say2.value.trim().slice(0, 1000), name = who.value.trim().slice(0, 60);
      if (KINDS[kind][1] && !words) { say2.focus(); say('Say what you think first, in your own words. Then save.'); return; }
      var m = { kind: kind, sentence: r.a, sentence_end: r.b };
      if (words) m.note = words;
      if (name) m.name = name;
      mine.push(m);
      store('versed-embed:name', name);
      sel = null; save(); paint(); closePanels();
      emit('mark', first, { kind: kind });
      if (data.versedInbox) {
        var body = JSON.stringify({ kind: kind, book_id: book.book_id, slug: slug, page: first.page, passage: first.seq, sentence: r.a, sentence_end: r.b, text: rangeText(r).slice(0, 2000), note: m.note, name: m.name, url: location.origin + location.pathname });
        try { navigator.sendBeacon(data.versedInbox, new Blob([body], { type: 'text/plain' })); } catch (e2) { /* the local mark still stands */ }
        say('Marked, and sent to the author. Thank you.');
      } else say('Marked for you. It stays in this browser; it is not sent to the author yet.');
    }
    markBtn.addEventListener('click', function () { if (markPanel.hidden) openMark(); else { closePanels(); clearSel(); } });
    kindRow.addEventListener('click', function (e) {
      var b = e.target.closest('[data-kind]'); if (!b) return;
      kind = b.dataset.kind;
      Array.prototype.forEach.call(kindRow.children, function (n) { n.setAttribute('aria-pressed', n === b ? 'true' : 'false'); });
      say('');
      if (!KINDS[kind][1]) { commit(); return; }
      say2.hidden = who.hidden = saveMark.hidden = false; speak.hidden = !Speech; unmark.hidden = true;
      write.hidden = false;
      say2.placeholder = KINDS[kind][2];
      if (KINDS[kind][1]) say2.focus();
    });
    saveMark.addEventListener('click', function () { if (kind) commit(); });
    unmark.addEventListener('click', function () {
      var r = range();
      mine = mine.filter(function (m) { return !(m.sentence <= r.b && m.sentence_end >= r.a); });
      sel = null; save(); paint(); closePanels(); say('Removed.');
    });
    function dictate(area, button, label) {
      var rec;
      try { rec = new Speech(); } catch (e3) { say('Dictation is not available in this browser.'); return; }
      rec.lang = document.documentElement.lang || 'en';
      rec.interimResults = false;
      button.textContent = 'Listening\u2026';
      rec.onresult = function (ev) { area.value = (area.value ? area.value + ' ' : '') + ev.results[0][0].transcript; };
      rec.onerror = function () { say('The microphone did not start. You can type instead.'); };
      rec.onend = function () { button.textContent = label; };
      audio.pause();
      rec.start();
    }
    if (Speech) speak.addEventListener('click', function () { speakInfo.hidden = false; dictate(say2, speak, 'Speak it'); });
    if (Speech) uSpeak.addEventListener('click', function () { say('Speaking uses your browser\u2019s own dictation; the audio goes to Google or Apple to be turned into text.'); dictate(uText, uSpeak, 'Speak it'); });

    // ---- companion: read, say what you think, then labelled help ------------------
    // The same rules as versed-app/src/lib/companion/companion.ts: source, asked, attempted, revealed, one direction.
    var NOTE_KINDS = { author_claim: 'The author\u2019s claim', reconstruction: 'Reconstruction', background: 'Background', analogy: 'Analogy', objection: 'Objection' };
    var DEFAULT_PROMPT = 'What is this passage claiming, and how does it get there?';
    function makerLabel(kindLabel, maker) { return maker.type === 'model' ? kindLabel + ' \u00B7 proposal by ' + maker.name + ', not reviewed' : kindLabel + ' \u00B7 ' + maker.name; }
    function companionProblems(c) {
      var problems = [], seen = {};
      if (!c || !Array.isArray(c.units) || !c.units.length) return ['no units'];
      if (!String(c.coverageNote || '').trim()) problems.push('coverageNote is empty');
      c.units.forEach(function (u) {
        if (seen[u.id]) problems.push('unit ' + u.id + ': duplicate id'); seen[u.id] = 1;
        if (!u.blockIds || !u.blockIds.length) problems.push('unit ' + u.id + ': no source blocks');
        (u.notes || []).forEach(function (n, k) {
          if (!NOTE_KINDS[n.kind]) problems.push('unit ' + u.id + ' note ' + k + ': unknown kind');
          if (!n.maker || !String(n.maker.name || '').trim()) problems.push('unit ' + u.id + ' note ' + k + ': maker has no name');
          if (n.kind === 'background' && !String(n.source || '').trim()) problems.push('unit ' + u.id + ' note ' + k + ': background without a source');
        });
        if (u.check && (!u.check.maker || !String(u.check.maker.name || '').trim())) problems.push('unit ' + u.id + ': check has no maker name');
      });
      return problems;
    }
    function prog(u) { return progress[u.id] || (progress[u.id] = { phase: 'source', attempt: '', skipped: false }); }
    function chipFor(u) { return text.querySelector('.stop[data-u="' + units.indexOf(u) + '"]'); }
    function reveal(u) {
      var p = prog(u);
      if (p.phase !== 'attempted' && p.phase !== 'revealed') return;   // no help before the reader's turn
      p.phase = 'revealed';
      uMine.hidden = false; uMine.textContent = p.skipped ? 'You skipped this one.' : 'You said: ' + p.attempt;
      uWrite.hidden = true; uAfter.hidden = false;
      uNotes.textContent = '';
      (u.notes || []).forEach(function (n) {
        var li = el('li'); li.appendChild(el('b', null, makerLabel(NOTE_KINDS[n.kind], n.maker)));
        li.appendChild(document.createTextNode(n.text + (n.source ? ' (Source: ' + n.source + ')' : '')));
        uNotes.appendChild(li);
      });
      uCheckQ.hidden = uCheckBtn.hidden = !u.check; uCheckA.hidden = true;
      if (u.check) { uCheckQ.textContent = 'Check yourself: ' + u.check.question; uCheckA.textContent = u.check.answer + ' (' + makerLabel('Answer', u.check.maker) + ')'; }
      var chip = chipFor(u); if (chip) { chip.classList.add('done'); chip.textContent = 'Notes'; }
      save();
    }
    function showUnit(u) {
      var p = prog(u);
      if (p.phase === 'source') p.phase = 'asked';
      closePanels(); say('');
      openUnit = u;
      uPrompt.textContent = u.prompt || DEFAULT_PROMPT;
      uMine.hidden = true; uText.value = ''; uWrite.hidden = false; uAfter.hidden = true;
      if (p.phase !== 'asked') reveal(u);
      unitPanel.hidden = false;
      save();
    }
    uSay.addEventListener('click', function () {
      var words = uText.value.trim().slice(0, 2000), p = prog(openUnit);
      if (!words) { uText.focus(); say('Write or say something first, or press Skip.'); return; }
      p.attempt = words; p.skipped = false; p.phase = 'attempted';
      say(''); emit('attempt', sentences[cur] || sentences[0], { unit: openUnit.id });
      reveal(openUnit);
    });
    uSkip.addEventListener('click', function () { var p = prog(openUnit); p.skipped = true; p.phase = 'attempted'; say(''); reveal(openUnit); });
    uCheckBtn.addEventListener('click', function () { uCheckA.hidden = false; uCheckBtn.hidden = true; });
    uGo.addEventListener('click', function () { closePanels(); if (resumeAt >= 0) { var at = resumeAt; resumeAt = -1; start(at); } });
    function setCompanion(on) {
      compOn = on; wrap.classList.toggle('comp', on); compBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (!on) closePanels();
    }
    compBtn.addEventListener('click', function () { setCompanion(!compOn); });
    function loadCompanion(c) {
      var problems = companionProblems(c);
      if (problems.length) { if (window.console) console.warn('Versed embed: companion not shown:', problems.join('; ')); return; }
      companion = c;
      if (saved.cv !== c.version) progress = {};   // attempts were about an older version
      c.units.forEach(function (u) {
        var last = -1;
        sentences.forEach(function (st) { if (u.blockIds.indexOf(st.bid) >= 0) last = st.i; });
        if (last < 0) return;                      // this unit's passage is not in the embedded pages
        units.push(u); unitAt[last] = u;
        var done = prog(u).phase === 'revealed';
        var chip = el('span', 'stop' + (done ? ' done' : ''), done ? 'Notes' : 'Your turn'); chip.dataset.u = units.length - 1;
        sentences[last].el.after(chip);
      });
      if (!units.length) return;
      cov.textContent = 'Companion: ' + c.coverageNote + ' It stops after each passage and asks what you think before showing any notes.';
      compBtn.hidden = false;
      setCompanion(true);
    }

    function see(i) {
      var list = others.filter(function (m) { return m.sentence_end === i; });
      closePanels(); say('');
      seeTitle.textContent = list.length + ' other reader' + (list.length > 1 ? 's' : '') + ' marked this';
      seeList.textContent = '';
      list.forEach(function (m) {
        var li = el('li', null, KINDS[m.kind][0] + (m.note ? ': ' + m.note : '') + (m.name ? ' (' + m.name + ')' : ''));
        li.style.setProperty('--c', 'var(--k-' + m.kind + ')');
        seeList.appendChild(li);
      });
      seePanel.hidden = false;
    }

    ['wheel', 'touchmove', 'keydown'].forEach(function (name) {
      window.addEventListener(name, function () { lastScroll = Date.now(); }, { passive: true });
    });

    // ---- start ----------------------------------------------------------------
    mine = mine.map(clean).filter(Boolean);
    setSize(size);
    setCurrent(typeof saved.at === 'number' && sentences[saved.at] ? saved.at : 0, true);
    Object.keys(notes).forEach(function (i) { if (sentences[i]) sentences[i].el.title = notes[i]; });
    paint();
    if (data.versedCompanion) fetch(data.versedCompanion).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) { if (c) loadCompanion(c); }).catch(function () { /* the reader works without a companion */ });
    var marksUrl = data.versedMarks || (data.versedInbox ? data.versedInbox + (data.versedInbox.indexOf('?') < 0 ? '?' : '&') + 'book=' + encodeURIComponent(book.book_id || slug || '') : '');
    if (marksUrl) fetch(marksUrl).then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
      others = (Array.isArray(list) ? list : list.marks || []).slice(0, 2000).map(clean).filter(Boolean);
      paint();
    }).catch(function () { /* the reader works without the map */ });
  }

  function mountAll() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-versed-src],[data-versed-book]'), mount);
  }
  window.VersedEmbed = { mount: mount, mountAll: mountAll };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAll); else mountAll();
})();
