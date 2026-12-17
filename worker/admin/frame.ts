// The admin page's frame (stage 105, ADR 0209, the drawing m9), last in the
// script: the narrow menu with icons, the phone's bottom bar with More, the
// colours' button, the address, the minute's refresh, and the start.

export const FRAME_JS = String.raw`
  // --- A page's head ---
  /** Choices in one line: [value, text]; the pressed one is value. pick(value). */
  function segment(label, options, value, pick, key) {
    var seg = el('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(function (o) {
      return el('button', { type: 'button', 'aria-pressed': String(o[0] === value), 'data-v': o[0], 'data-k': key + ':' + o[0], onclick: function (e) {
        if (e.currentTarget.getAttribute('aria-pressed') === 'true') return;
        Array.prototype.forEach.call(seg.children, function (b) { b.setAttribute('aria-pressed', String(b === e.currentTarget)); });
        pick(o[0]);
      } }, o[1]);
    }));
    return seg;
  }
  var MENU = [['overview'], ['reports', 'hidden', 'images'], ['accounts'], ['numbers'], ['features', 'limits'], ['log']];
  var BAR = ['overview', 'reports', 'accounts', 'features'];
  var MORE = ['numbers', 'log'];
  function groupOf(p) { return MENU.filter(function (g) { return g.indexOf(p) >= 0; })[0]; }

  /** o: {sub: the group's first place, for the phone's choice of places; after: beside the title; tools: at the right}. */
  function head(title, o) {
    o = o || {};
    return el('div', { class: 'head' + (o.sub ? ' has-sub' : '') },
      el('h1', { tabindex: '-1' }, title), o.after,
      o.sub && el('nav', { class: 'seg sub', 'aria-label': 'In this place' }, groupOf(o.sub).map(function (p) { return el('a', { href: '#' + p, 'aria-current': p === place ? 'page' : null, 'data-k': 'sub:' + p }, views[p].title); })),
      readButton(), o.tools && el('div', { class: 'tools' }, o.tools));
  }

  // --- When the page was read (A39), and reading it again ---
  function readButton() {
    return el('button', { type: 'button', class: 'again', 'data-k': 'again', onclick: function () { readAll(livePaths().concat([REPORTS_PATH])); } }, icon('again', 16), el('span'));
  }
  function tellRead() {
    var b = app.querySelector('main .again');
    if (!b) return;
    var es = livePaths().map(entry), at = es.map(function (e) { return e.at; }).filter(Boolean), old = at.length ? Math.min.apply(null, at) : 0;
    var busy = es.some(function (e) { return e.busy; });
    b.classList.toggle('is-busy', busy);
    b.setAttribute('aria-busy', String(busy));
    b.lastChild.textContent = old ? localTime(old) : '';
    b.title = (old ? 'Read ' + TIMES.full(old) + ' (' + utcText(old) + '). ' : '') + 'Read again';
    b.setAttribute('aria-label', (old ? 'Read at ' + localTime(old) + '. ' : '') + 'Read again');
  }

  // --- Light and dark: one button, kept in the browser, the system's until it is pressed ---
  var THEME_KEY = 'webcockpit-admin-theme';
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  var theme = '';
  try { theme = localStorage.getItem(THEME_KEY) || ''; } catch (e) { /* no storage: the system's */ }
  if (theme !== 'light' && theme !== 'dark') theme = '';
  function isDark() { return theme ? theme === 'dark' : systemDark.matches; }
  function applyTheme() {
    if (theme) document.documentElement.dataset.theme = theme;
    Array.prototype.forEach.call(document.querySelectorAll('.theme'), function (b) {
      var text = isDark() ? 'Light colours' : 'Dark colours';
      b.replaceChildren(icon(isDark() ? 'sun' : 'moon', 22), el('span', null, b.dataset.long ? text : isDark() ? 'Light' : 'Dark'));
      b.setAttribute('aria-label', text);
    });
  }
  function themeButton(cls, long) {
    return el('button', { type: 'button', class: cls + ' theme', 'data-long': long, 'data-k': long ? null : 'theme', onclick: function () {
      theme = isDark() ? 'light' : 'dark';
      try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* kept while the page is open */ }
      applyTheme();
    } });
  }
  systemDark.addEventListener('change', applyTheme);

  // --- The menu and the bar, made once; a page changes only what is marked ---
  var place = 'overview';
  var main = el('main');
  var version = '';
  function placeLink(p, cls, n) { return el('a', { href: '#' + p, class: cls, 'data-place': p, 'data-k': cls + ':' + p }, icon(p, n), el('span', null, views[p].title), p === 'reports' && el('span', { class: 'badge', hidden: true })); }
  function footText() {
    var s = entry(STATS).v, env = s ? s.environment : '';
    return el('p', { class: 'env' + (env && env !== 'production' ? ' is-test' : '') }, env && el('span', null, env), version && el('span', null, sr('version '), version));
  }
  var moreButton = el('button', { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'data-k': 'more', onclick: function () { if (sheet) closeMore(); else openMore(); } }, icon('more', 23), el('span', null, 'More'));
  var rail = el('div', { class: 'rail' },
    el('nav', { 'aria-label': 'Places' }, MENU.map(function (g) { return el('div', { class: 'group' }, g.map(function (p) { return placeLink(p, 'place', 22); })); })),
    el('div', { class: 'foot' }, themeButton('place'), el('div', { class: 'where' })));
  var bar = el('nav', { class: 'bar', 'aria-label': 'Places' }, BAR.map(function (p) { return placeLink(p, 'tab', 23); }), moreButton);
  function tellPlace() {
    Array.prototype.forEach.call(rail.querySelectorAll('[data-place]'), function (a) { current(a, a.dataset.place === place); });
    var first = groupOf(place)[0];
    Array.prototype.forEach.call(bar.querySelectorAll('[data-place]'), function (a) { current(a, a.dataset.place === first); });
    current(moreButton, MORE.indexOf(place) >= 0);
  }
  function current(a, on) {
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  /** How many things wait: on every page, read each minute. */
  function tellBadge() {
    var d = entry(REPORTS_PATH).v, n = d ? d.items.length : 0;
    Array.prototype.forEach.call(app.querySelectorAll('.badge'), function (b) {
      b.hidden = !n;
      b.replaceChildren();
      if (n) add(b, [n >= QUEUE_SHOWN ? QUEUE_SHOWN + '+' : String(n), sr(n === 1 ? ' waits for a decision' : ' wait for a decision')]);
    });
  }
  function tellEnv() { rail.querySelector('.where').replaceChildren(footText()); }

  var sheet = null;
  function closeMore() {
    if (!sheet) return;
    var had = sheet.contains(document.activeElement);
    sheet.remove();
    sheet = null;
    app.inert = false;
    moreButton.setAttribute('aria-expanded', 'false');
    if (had) moreButton.focus({ preventScroll: true });
  }
  function openMore() {
    sheet = el('div', { class: 'veil is-low', onclick: function (e) { if (e.target === sheet) closeMore(); } }, el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'More' },
      MORE.map(function (p) { var a = el('a', { href: '#' + p, onclick: closeMore }, icon(p, 22), el('span', null, views[p].title)); current(a, p === place); return a; }),
      themeButton('in-sheet', 'long'), footText()));
    sheet.addEventListener('keydown', function (e) { if (e.key === 'Tab') keepFocus(e, sheet); });
    document.body.append(sheet);
    applyTheme();
    app.inert = true;
    moreButton.setAttribute('aria-expanded', 'true');
    sheet.querySelector('a').focus();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (sheet) closeMore();
    else if (pop) closePop(true);
  });

  // --- The address: #place, #place/what-is-open ---
  /** The places of the page before stage 105 → where their things are now. */
  var OLD = { account: 'accounts', use: 'numbers', storage: 'numbers', sharing: 'numbers', flags: 'features' };
  function parseHash() {
    var h = location.hash.slice(1), i = h.indexOf('/'), name = i < 0 ? h : h.slice(0, i), rest = i < 0 ? '' : h.slice(i + 1);
    try { rest = decodeURIComponent(rest); } catch (e) { /* kept as written */ }
    if (has(OLD, name)) {
      // #use/90d kept the range; the section is what is gone to.
      if (OLD[name] === 'numbers') rest = (rest && rest !== '24h' ? rest + '/' : '') + name;
      name = OLD[name];
    }
    if (!views[name]) { name = 'overview'; rest = ''; }
    return { place: name, item: rest };
  }
  var shown = null;
  function setOpened(key) {
    opened = key;
    var v = views[place], pre = v.prefix ? v.prefix() : '';
    var h = hashOf(place, (pre ? pre + (key ? '/' : '') : '') + key);
    if (location.hash !== h) history.replaceState(null, '', h);
    shown = location.hash;
  }
  var look = false;
  /** Once after a page opens at something: it is brought onto the screen. */
  function showOpened() {
    if (!look || !opened) return;
    var e = document.getElementById('at-' + opened), row = main.querySelector('.row[aria-expanded=true]');
    if (e) e.scrollIntoView({ block: 'start' });
    else if (row && row.parentNode.getBoundingClientRect().bottom > window.innerHeight - 70) row.parentNode.scrollIntoView({ block: row.parentNode.offsetHeight > window.innerHeight - 150 ? 'start' : 'center' });
    // Until everything over it is read.
    look = livePaths().some(function (p) { return entry(p).busy; });
  }

  function draw() {
    var v = views[place], old = main;
    main = el('main', null, el('div', { class: 'in' + (v.board ? ' is-board' : '') }));
    parts = [];
    old.replaceWith(main);
    v.render(main.firstChild);
    drawPlots();
    tellRead();
    tellTimes();
  }
  function route() {
    if (!app.isConnected) {
      // An older page's script (a test's earlier start): it stops listening.
      window.removeEventListener('hashchange', route);
      return;
    }
    if (location.hash === shown) return;
    var r = parseHash(), v = views[r.place], inside = main.contains(document.activeElement);
    closePop();
    closeAsk();
    closeMore();
    place = r.place;
    opened = v.take ? v.take(r.item) : r.item;
    if (r.place !== 'overview' || r.item) setOpened(opened);
    else shown = location.hash;
    document.title = 'WebCockpit admin · ' + v.title;
    tellPlace();
    look = !!opened;
    draw();
    window.scrollTo(0, 0);
    showOpened();
    if (inside) focusHead();
  }

  // --- The minute ---
  // The database's free rows are shared with the whole site, so an open page
  // asks for little: the reports' queue each minute (the number on every
  // page), what the open view names each fifth, nothing while the page is
  // hidden or nobody has touched it for half an hour.
  var SLOW_MS = 5 * 60000;
  var IDLE_MS = 30 * 60000;
  var ticked = Date.now();
  var touched = Date.now();
  function idle() { return Date.now() - touched >= IDLE_MS; }
  function tick() {
    if (document.hidden) return;
    tellTimes();
    if (idle()) return;
    ticked = Date.now();
    // (Half a minute's slack: an answer comes a moment after its tick.)
    var due = (views[place].poll ? views[place].poll() : []).filter(function (p) { return ticked - entry(p).at >= SLOW_MS - 30000; });
    readAll([REPORTS_PATH].concat(due));
  }
  /** Somebody is here: what was missed is read at once. */
  function touch() {
    touched = Date.now();
    if (app.isConnected && !document.hidden && touched - ticked >= 60000) tick();
  }
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(function (t) { document.addEventListener(t, touch, { capture: true, passive: true }); });
  var minute = setInterval(function () {
    if (!app.isConnected) clearInterval(minute);
    else tick();
  }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) touch(); });

  // --- The start ---
  app.replaceChildren(rail, main, bar);
  applyTheme();
  var lowScreen = window.matchMedia('(min-width: 1041px) and (max-height: 860px)');
  narrow.addEventListener('change', function () { closePop(); closeMore(); if (app.isConnected) draw(); });
  lowScreen.addEventListener('change', function () { drawPlots(true); });
  window.addEventListener('resize', function () { drawPlots(); });
  window.addEventListener('hashchange', route);
  route();
  want(REPORTS_PATH);
  want(STATS);
  // The version of the site, when it says one (a build's release.json; the dev server has none).
  fetch('/release.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
    if (r && typeof r.version === 'string') { version = r.version; tellEnv(); }
  }).catch(function () { /* shown without it */ });
`;
