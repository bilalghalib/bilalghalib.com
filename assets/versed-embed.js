/*
 * Versed embed: a public Versed book read aloud inside any web page.
 *
 *   <div data-versed-src="essay.versed.json"></div>
 *   <script src="versed-embed.js" defer></script>
 *
 * Attributes on the element
 *   data-versed-src    a file baked by tools/versed_embed_bake.py (words, timings, audio addresses)
 *   data-versed-book   a public book id, read live from the Versed API when no file is given
 *                      (works only on sites the API allows; versed.page today)
 *   data-versed-slug   the public reader slug, for the Continue in Versed link
 *   data-versed-text   address of the full text, handed to the visitor's AI
 *   data-versed-inbox  address that receives "confused here" marks as JSON; without it
 *                      marks stay in the visitor's browser
 *
 * What it does: plays the Versed audio, lights each word, jumps to any sentence on a
 * tap, opens the visitor's own AI on the current sentence and pauses until they come
 * back, and lets them mark a sentence as confusing. It keeps no account, sets no
 * cookie, and sends nothing anywhere unless data-versed-inbox is set.
 *
 * The page it sits in can listen: the element fires versed:sentence, versed:ask,
 * versed:return and versed:confused, each with { index, text, page, passage }.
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

  var CSS = [
    ':host{display:block;font:inherit;color:inherit;--a:var(--versed-accent,#c2560a);--bar:var(--versed-bar-bg,#17201b);--bar-ink:var(--versed-bar-ink,#f2f5f1)}',
    '*{box-sizing:border-box}',
    '.text{max-width:68ch;line-height:1.7}',
    '.text p,.text h2,.text h3{margin:0 0 1.1em}',
    '.text h2{font-size:1.35em;line-height:1.25}.text h3{font-size:1.15em;line-height:1.3}',
    '.s{cursor:pointer;border-radius:4px;padding:.12em 0;-webkit-box-decoration-break:clone;box-decoration-break:clone}',
    '.s:hover{background:color-mix(in srgb,currentColor 6%,transparent)}',
    '.s.cur{background:color-mix(in srgb,var(--a) 10%,transparent)}',
    '.s.confused{text-decoration:underline wavy var(--a);text-underline-offset:.3em}',
    '.s.noted::after{content:"\\270E";color:var(--a);font-size:.8em;margin-inline-start:.25em}',
    '.w.on{background:color-mix(in srgb,var(--a) 32%,transparent);border-radius:3px;box-shadow:0 0 0 2px color-mix(in srgb,var(--a) 32%,transparent)}',
    '.dock{position:sticky;bottom:12px;z-index:5;margin-top:1.5em;max-width:68ch;background:var(--bar);color:var(--bar-ink);border-radius:18px;padding:10px 12px;box-shadow:0 8px 30px rgba(0,0,0,.22);font-size:.92em;line-height:1.35}',
    '.row{display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
    '.grow{flex:1 1 auto}',
    'button,a.b{font:inherit;color:inherit;background:transparent;border:1px solid color-mix(in srgb,var(--bar-ink) 28%,transparent);border-radius:999px;padding:7px 13px;cursor:pointer;text-decoration:none;white-space:nowrap;min-height:38px;display:inline-flex;align-items:center}',
    'button:hover,a.b:hover{border-color:var(--bar-ink)}',
    'button:focus-visible,a.b:focus-visible,textarea:focus-visible{outline:2px solid var(--a);outline-offset:2px}',
    'button.play{background:var(--a);border-color:var(--a);color:#fff;min-width:84px;justify-content:center;font-weight:600}',
    'button[aria-pressed="true"]{background:var(--bar-ink);color:var(--bar);border-color:var(--bar-ink)}',
    'button.sq{padding:7px 10px}',
    '.panel{margin-top:10px;padding-top:10px;border-top:1px solid color-mix(in srgb,var(--bar-ink) 18%,transparent);display:grid;gap:8px}',
    '.panel[hidden]{display:none}',
    '.q{margin:0;opacity:.8;font-style:italic;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
    '.small{margin:0;opacity:.75;font-size:.9em}',
    '.status{margin:0;font-weight:600}',
    'textarea{font:inherit;width:100%;min-height:3.4em;padding:8px 10px;border-radius:10px;border:1px solid color-mix(in srgb,var(--bar-ink) 28%,transparent);background:color-mix(in srgb,var(--bar-ink) 8%,transparent);color:inherit;resize:vertical}',
    '.msg{padding:1em 0;opacity:.75}',
    '.sm{display:none}','@media (max-width:560px){.dock{border-radius:14px;padding:8px}.hide-s,.grow,.lg{display:none}.sm{display:inline}.row{gap:6px}button,a.b{padding:6px 11px}button.play{min-width:76px}}',
    '@media (prefers-reduced-motion:no-preference){.w{transition:background .08s}}'
  ].join('');

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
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
      if (words.length) blocks.push({ seq: block.sequence, type: block.block_type || 'paragraph', level: block.heading_level, words: words });
    });
    return blocks.length ? { page: pageNumber, audio: audio.audio_url, ms: audio.duration_ms, blocks: blocks } : null;
  }

  function loadLive(bookId, opts) {
    var pages = [];
    function next(n) {
      return fetch(ORIGIN + '/api/page-data?book_id=' + encodeURIComponent(bookId) + '&page_number=' + n)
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
      : loadLive(data.versedBook, { slug: data.versedSlug, title: data.versedTitle, author: data.versedAuthor });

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
    var marks = saved.confused || {}, notes = saved.notes || {};
    var sentences = [], pageWords = [];   // pageWords[pageIdx] = timed words in order
    var cur = -1, onWord = null, away = null, mode = 'talk', lastScroll = 0, raf = 0;
    var audio = new Audio(); audio.preload = 'none';
    var loadedPage = -1;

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
            sent = { i: sentences.length, pageIdx: pageIdx, page: page.page, seq: block.seq, block: p, el: el('span', 's'), words: [], start: null };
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
    sentences.forEach(function (s) {
      s.text = s.words.map(function (w) { return w.el.textContent; }).join(' ');
      if (marks[s.i]) s.el.classList.add('confused');
      if (notes[s.i]) s.el.classList.add('noted');
    });
    root.appendChild(text);

    // ---- dock -------------------------------------------------------------
    var dock = el('div', 'dock');
    var row = el('div', 'row');
    var play = el('button', 'play', 'Listen'); play.type = 'button';
    var back = el('button', 'sq', '‹'); back.type = 'button'; back.setAttribute('aria-label', 'Previous sentence');
    var fwd = el('button', 'sq', '›'); fwd.type = 'button'; fwd.setAttribute('aria-label', 'Next sentence');
    var speed = el('button', 'sq hide-s', '1×'); speed.type = 'button'; speed.setAttribute('aria-label', 'Reading speed');
    function two(node, long, short) {   // full label on a wide screen, short one on a phone
      node.setAttribute('aria-label', long);
      node.appendChild(el('span', 'lg', long)); node.appendChild(el('span', 'sm', short));
      return node;
    }
    var askBtn = two(el('button'), 'Ask about this', 'Ask'); askBtn.type = 'button'; askBtn.setAttribute('aria-expanded', 'false');
    var lost = two(el('button'), 'Confused here', 'Confused'); lost.type = 'button'; lost.setAttribute('aria-pressed', 'false');
    var open = two(el('a', 'b'), 'Continue in Versed', 'Versed \u2197'); open.target = '_blank'; open.rel = 'noopener';
    [play, back, fwd, speed, el('span', 'grow'), askBtn, lost, open].forEach(function (n) { row.appendChild(n); });
    dock.appendChild(row);

    var askPanel = el('div', 'panel'); askPanel.hidden = true;
    var quote = el('p', 'q');
    var modeRow = el('div', 'row'); modeRow.setAttribute('role', 'group'); modeRow.setAttribute('aria-label', 'How do you want to look at it?');
    Object.keys(MODES).forEach(function (id) {
      var b = el('button', null, MODES[id][0]); b.type = 'button'; b.dataset.mode = id;
      b.setAttribute('aria-pressed', id === mode ? 'true' : 'false');
      modeRow.appendChild(b);
    });
    var aiRow = el('div', 'row');
    Object.keys(AIS).forEach(function (id) {
      var b = el('button', id === 'claude' ? 'play' : null, 'Ask ' + AIS[id][0]); b.type = 'button'; b.dataset.ai = id;
      aiRow.appendChild(b);
    });
    [quote, modeRow, aiRow, el('p', 'small', 'This opens your own AI in a new tab with this sentence. The reader waits here until you come back. This site never sees what you type there.')]
      .forEach(function (n) { askPanel.appendChild(n); });
    dock.appendChild(askPanel);

    var backPanel = el('div', 'panel'); backPanel.hidden = true;
    var note = el('textarea'); note.setAttribute('aria-label', 'What did you find?'); note.placeholder = 'A line for yourself, if you like';
    var carry = el('button', 'play', 'Carry on'); carry.type = 'button';
    var backRow = el('div', 'row'); backRow.appendChild(carry);
    [el('p', 'status', 'Welcome back. What did you find?'), note, backRow, el('p', 'small', 'Your note stays in this browser, beside the sentence.')]
      .forEach(function (n) { backPanel.appendChild(n); });
    dock.appendChild(backPanel);

    var status = el('p', 'small'); status.setAttribute('role', 'status'); status.hidden = true; status.style.marginTop = '8px';
    dock.appendChild(status);
    root.appendChild(dock);

    // ---- helpers ----------------------------------------------------------
    function emit(name, s) {
      host.dispatchEvent(new CustomEvent('versed:' + name, { bubbles: true, detail: { index: s.i, text: s.text, page: s.page, passage: s.seq } }));
    }
    function save() { store(key, { at: cur, confused: marks, notes: notes }); }
    function say(textValue) { status.textContent = textValue; status.hidden = !textValue; }
    function playable(i) { var s = sentences[i]; return s && s.start != null && book.pages[s.pageIdx].audio; }
    function seek(from, step) { for (var i = from; i >= 0 && i < sentences.length; i += step) if (playable(i)) return i; return -1; }

    function setCurrent(i, quiet) {
      if (i === cur || !sentences[i]) return;
      if (sentences[cur]) sentences[cur].el.classList.remove('cur');
      cur = i;
      var s = sentences[i];
      s.el.classList.add('cur');
      quote.textContent = s.text;
      lost.setAttribute('aria-pressed', marks[i] ? 'true' : 'false');
      open.href = slug
        ? ORIGIN + '/read/' + slug + '/' + s.page + '?passage=' + s.seq
        : ORIGIN + '/listen?bookId=' + book.book_id + '&page=' + s.page + '&passage=' + s.seq;
      if (!quiet) { save(); emit('sentence', s); }
    }

    function follow(s) {
      if (Date.now() - lastScroll < 4000) return;
      var r = s.el.getBoundingClientRect(), h = window.innerHeight;
      if (r.top < h * 0.12 || r.bottom > h * 0.7) {
        var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
        s.el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
      }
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
          if (word.sent !== cur) { setCurrent(word.sent); follow(sentences[word.sent]); }
        }
      }
      raf = requestAnimationFrame(tick);
    }

    function start(i) {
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

    function closePanels() { askPanel.hidden = true; backPanel.hidden = true; askBtn.setAttribute('aria-expanded', 'false'); }

    // ---- wiring -----------------------------------------------------------
    audio.addEventListener('play', function () { play.textContent = 'Pause'; if (!raf) raf = requestAnimationFrame(tick); });
    audio.addEventListener('pause', function () { play.textContent = 'Listen'; });
    audio.addEventListener('ended', function () {
      var next = -1;
      for (var i = 0; i < sentences.length; i++) if (sentences[i].pageIdx > loadedPage && playable(i)) { next = i; break; }
      if (next >= 0) start(next); else { if (onWord) onWord.el.classList.remove('on'); onWord = null; }
    });
    audio.addEventListener('error', function () { if (audio.src) say('The audio did not load. You can still read, or open it in Versed.'); });

    play.addEventListener('click', function () {
      closePanels();
      if (!audio.paused) { audio.pause(); return; }
      if (loadedPage >= 0 && sentences[cur] && sentences[cur].pageIdx === loadedPage && audio.currentTime > 0 && !audio.ended) audio.play();
      else start(cur < 0 ? 0 : cur);
    });
    back.addEventListener('click', function () { var i = seek((cur < 0 ? 0 : cur) - 1, -1); if (i >= 0) audio.paused ? setCurrent(i) : start(i); if (audio.paused && i >= 0) loadedPage = -1; });
    fwd.addEventListener('click', function () { var i = seek(cur + 1, 1); if (i >= 0) audio.paused ? setCurrent(i) : start(i); if (audio.paused && i >= 0) loadedPage = -1; });
    var rates = [1, 1.25, 1.5, 0.85], rate = 0;
    speed.addEventListener('click', function () { rate = (rate + 1) % rates.length; audio.playbackRate = audio.defaultPlaybackRate = rates[rate]; speed.textContent = rates[rate] + '×'; });

    text.addEventListener('click', function (e) {
      if (String(window.getSelection && window.getSelection()).length > 0) return;   // selecting text is not a tap
      var target = e.target.closest ? e.target.closest('.s') : null;
      if (!target) return;
      closePanels();
      start(Number(target.dataset.i));
    });

    askBtn.addEventListener('click', function () {
      if (cur < 0) setCurrent(0);
      var show = askPanel.hidden;
      closePanels();
      say('');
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

    function returned() {
      if (!away || document.visibilityState !== 'visible') return;
      closePanels();
      say('');
      note.value = notes[away.i] || '';
      backPanel.hidden = false;
      emit('return', sentences[away.i]);
    }
    document.addEventListener('visibilitychange', returned);
    carry.addEventListener('click', function () {
      if (!away) return;
      var i = away.i, value = note.value.trim().slice(0, 1000);
      if (value) { notes[i] = value; sentences[i].el.classList.add('noted'); sentences[i].el.title = value; }
      away = null;
      save();
      closePanels();
      var from = seek(Math.max(0, i - 1), 1);   // back up one sentence, so the thread is easy to pick up
      start(from < 0 ? i : from);
    });

    lost.addEventListener('click', function () {
      if (cur < 0) setCurrent(0);
      var s = sentences[cur], on = !marks[cur];
      if (on) marks[cur] = 1; else delete marks[cur];
      s.el.classList.toggle('confused', on);
      lost.setAttribute('aria-pressed', on ? 'true' : 'false');
      save();
      emit('confused', s);
      if (data.versedInbox && on) {
        var body = JSON.stringify({ kind: 'confused', book_id: book.book_id, slug: slug, page: s.page, passage: s.seq, sentence: s.i, text: s.text, url: location.origin + location.pathname });
        try { navigator.sendBeacon(data.versedInbox, new Blob([body], { type: 'text/plain' })); } catch (e2) { /* the local mark still stands */ }
        say('Marked. The author will see that this sentence lost a reader. Nothing about you is sent.');
      } else {
        say(on ? 'Marked for you. It stays in this browser; it is not sent to the author yet.' : '');
      }
    });

    ['wheel', 'touchmove', 'keydown'].forEach(function (name) {
      window.addEventListener(name, function () { lastScroll = Date.now(); }, { passive: true });
    });

    if (typeof saved.at === 'number' && sentences[saved.at]) setCurrent(saved.at, true); else setCurrent(0, true);
    if (saved.at > 0) play.textContent = 'Listen';
    Object.keys(notes).forEach(function (i) { if (sentences[i]) sentences[i].el.title = notes[i]; });
  }

  function mountAll() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-versed-src],[data-versed-book]'), mount);
  }
  window.VersedEmbed = { mount: mount, mountAll: mountAll };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAll); else mountAll();
})();
