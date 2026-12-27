/* Every page: the phone menu, the email address, the letters form. Home: the Versed sentence. About: "Ask an AI". */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };

  // The menu on a phone
  var toggle = $('.menu'), nav = $('.site-nav');
  if (toggle) {
    var setMenu = function (open) { nav.classList.toggle('is-open', open); toggle.setAttribute('aria-expanded', open); toggle.textContent = open ? 'Close' : 'Menu'; };
    toggle.addEventListener('click', function () { setMenu(!nav.classList.contains('is-open')); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); toggle.focus(); } });
  }

  // The address is assembled in the browser, so simple scrapers never see it
  var a = ['gb', 'moc.bilahglalib'].map(function (s) { return s.split('').reverse().join(''); }), mail = a[0] + String.fromCharCode(64) + a[1];
  $$('.mail').forEach(function (m) { m.href = 'mai' + 'lto:' + mail; m.textContent = mail; });

  // "Let's stay in touch" goes to the same list as the form on versed.page. That endpoint stores the sentence it
  // knows for each source, so if the words on the page change, change them in versed-app (keep-in-touch.ts) too.
  $$('.letters form').forEach(function (form) {
    var field = form.elements.email, button = $('button', form), said = $('.said', form.parentNode), chosen, wrong = 'That email address does not look right.';
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = field.value.trim();
      if (!email || !field.checkValidity()) { said.textContent = wrong; field.focus(); return; }
      chosen = form.elements.source.value; button.disabled = true; said.textContent = '';
      fetch('https://www.versed.page/api/keep-in-touch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, source: chosen, website: form.elements.website.value }) })
        .then(function (r) {
          if (r.status === 400) return r.json().then(function (b) { if (b.error !== 'invalid_email') throw new Error(b.error); said.textContent = wrong; });
          if (!r.ok) throw new Error(r.status);
          form.hidden = true; said.textContent = "Thank you! I'll write to you." + (chosen === 'bilalghalib' ? '' : ' If you want to tell me more now, my email is ' + mail + '.');
        })
        .catch(function () { said.textContent = "That didn't save. Please try it again, or email me at " + mail + '.'; })
        .then(function () { button.disabled = false; });
    });
  });

  // One sentence from Versed: a word lights up with its match in the other language
  var demo = $('.demo');
  if (demo) {
    var words = $$('button', demo), timer, step = 0;
    var light = function (n) { words.forEach(function (w) { var on = w.dataset.w === String(n); w.classList.toggle('is-lit', on); w.setAttribute('aria-pressed', on); }); };
    var stop = function () { clearInterval(timer); };
    words.forEach(function (w) {
      ['click', 'focus', 'pointerenter'].forEach(function (type) { w.addEventListener(type, function () { stop(); light(w.dataset.w); }); });
    });
    light(1);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (seen, watch) {
        if (!seen[0].isIntersecting) return;
        watch.disconnect();
        timer = setInterval(function () { step += 1; light(step % 4 + 1); if (step === 8) stop(); }, 1100);
      }, { threshold: .6 }).observe(demo);
    }
  }

  // "What could we make together?": the prompt is built here and opened in the visitor's chosen AI.
  // Nothing is sent to this server. A short profile rides along in case the AI can't fetch llms.txt.
  var form = $('#ask-form');
  if (form) {
    var who = $('#ask-me'), pick = 'claude';
    form.addEventListener('click', function (e) { var b = e.target.closest('[data-ai]'); if (b) pick = b.dataset.ai; });
    var profile = 'Bilal Ghalib: teaches data protection, including a course at the Université Catholique de Lille, and is looking for more schools to teach; runs half-day, people-first AI literacy workshops (EU AI Act) for schools and teams in Lille and Paris; builds Cursive (a writing companion) and Sourced (shows what an AI assumes about you) at Adab Studio; co-founded Bloom, an accelerator for 1,000+ social entrepreneurs in 16 countries, and the first hackerspaces in Ann Arbor and Baghdad; Learning Sciences thesis, Université de Paris. Book a call: https://calendly.com/bilalg/bilal-25mins';
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var me = who.value.trim().slice(0, 600);
      var q = "I'm on Bilal Ghalib's website. Read his profile at https://bilalghalib.com/llms.txt (if you can't open it, use this summary: " + profile + ').\n\n'
        + (me ? 'About me: ' + me : "I haven't said who I am yet. Ask me two short questions first.")
        + '\n\nBe honest and specific, and keep it short:\n1. Where does my work genuinely overlap with his?\n2. Two or three concrete things we could do together (a course, a workshop, a project, a talk).\n3. Where we probably don\'t fit.\nThen draft the first message I could send him.';
      var url = { claude: 'https://claude.ai/new?q=', chatgpt: 'https://chatgpt.com/?q=', perplexity: 'https://www.perplexity.ai/search?q=' }[pick] + encodeURIComponent(q);
      window.open(url, '_blank', 'noopener');
    });
  }
})();
