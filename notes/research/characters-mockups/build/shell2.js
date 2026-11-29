// The review shell: Variant A / B, the screen, and the stage (one or two
// <iframe srcdoc> built from MK_DATA). The address keeps the place:
// #<screen>[.<char>][.bare]   (round 2: variant B only)   (bare: the stage only, for screenshots).
(function () {
  const root = document.getElementById('sh-root');
  const stage = document.getElementById('sh-stage');
  const note = document.getElementById('sh-note');
  const SCREENS = ['start', 'overview', 'page', 'picker', 'phone'];
  const NOTES = {
    start: '<b>The start menu, logged in.</b> The new row Characters sits in the “mine” zone, right under the account row, only when logged in. Its letter is R (C is Community’s); the note is the number of characters. Click it.',
    a: {
      overview: '<b>A · Overview.</b> A hall of iron cards in the Character pane’s language: the square iron portrait with the name in its glass band, the level ring on its corner (gold: xp to the next level, teal: tp), the race, the age with its seven-step track, the seven in-game stats (%G; green and red: what age adds or takes), last played. Last played first. Click a card.',
      page: '<b>A · Character page.</b> The Character pane grown to a page: the left column (portrait, ring, name and title, race, alignment, Change portrait, Runs with, the snapshot’s age, Remove), and the pane’s folder tabs: Stats (the %G cells, age and its modifiers as the pane shows them, Base / Training / Current / Age / In game), Lore (life and belongings, whereabouts), Chronicle (timeline, the notes on parchment).',
      picker: '<b>A · Change portrait.</b> The look picker of stage 80 as it is (its own classes), over the page: Automatic / Library / My images, the preview and “Show my look to others”. Click the tabs, a token, the switch.',
      phone: '<b>A · Phone.</b> The overview in two columns (scrolls), and the page with the folder tabs across the top. Tap a card on the left to open it on the right.',
    },
    b: {
      overview: '<b>Overview.</b> Ruled slips in three columns: square portrait, name, level, race and age, the seven stats the game uses (%G) plainly, last played and the first citizenship. Last played first. Click a slip.',
      page: '<b>Character page.</b> The larger portrait carries the level ring on its corner; the timeline sits top right. Below the head: Age (with what age gives HP, mana and moves) and Stats (Base %B, Rerolled %b, Trained, Age, Current %G), Life and belongings and Whereabouts; Notes and Remove under the timeline. “As of …” at the very bottom right.',
      picker: '<b>Change portrait.</b> The look picker of stage 80 as it is, over the page: Automatic / Library / My images, the preview, “Show my look to others”. Click the tabs, a token, the switch.',
      phone: '<b>Phone.</b> One slip per row; the page in one column (scrolls): head with the ring on the portrait, age and stats, life and whereabouts, timeline, notes. Tap a slip on the left to open it on the right.',
    },
  };
  let cur = { v: 'b', s: 'overview', c: 'rasta', t: 'stats', bare: false, pc: 'rasta', pt: 'stats' };

  function parse() {
    let h = '';
    try { h = decodeURIComponent(location.hash.replace(/^#/, '')); } catch (_) {}
    const p = h.split('.').filter(Boolean);
    cur.bare = p.includes('bare');
    if (p[0] === 'b') p.shift();
    if (SCREENS.includes(p[0])) cur.s = p[0];
    const ch = MK_DATA_CHARS().find((c) => c.id === p[1]);
    if (ch) cur.c = cur.pc = ch.id;
    if (p.includes('scroll')) cur.scroll = true;
  }
  function MK_DATA_CHARS() {
    if (!window.__chars) {
      const w = {};
      new Function('window', MK_DATA.data)(w);
      window.__chars = w.MK_CHARS;
    }
    return window.__chars;
  }

  const TOUCH = [['(pointer: coarse)', '(min-width: 0px)'], ['(pointer: fine)', '(max-width: 0px)'], ['(hover: hover)', '(max-width: 0px)'], ['(hover: none)', '(min-width: 0px)']];
  const DESK = [['(pointer: coarse)', '(max-width: 0px)'], ['(pointer: fine)', '(min-width: 0px)'], ['(hover: hover)', '(min-width: 0px)'], ['(hover: none)', '(max-width: 0px)']];
  const cssFor = {};
  function css(view) {
    if (!cssFor[view]) {
      let c = MK_DATA.css;
      for (const [a, b] of view === 'p' ? TOUCH : DESK) c = c.split(a).join(b);
      cssFor[view] = c;
    }
    return cssFor[view];
  }
  function doc(o) {
    const view = o.view;
    const mk = Object.assign({ sky: MK_DATA.sky[view], P: MK_DATA.P, T: MK_DATA.T, TP: MK_DATA.TP, map: MK_DATA.map }, o);
    const end = '</' + 'script>';
    const sk = o.screen === 'start' ? MK_DATA.skel[view].start : MK_DATA.skel[view].box;
    return `<!doctype html><html ${MK_DATA.attrs[view]}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css(view)}</style></head>` +
      `<body>${sk}<script>window.MK=${JSON.stringify(mk).replace(/</g, '\\u003c')};${end}<script>${MK_DATA.data}${end}<script>${MK_DATA.mock}${end}` +
      (o.scroll ? `<script>setTimeout(()=>{for(const e of document.querySelectorAll('.mk-win,.mk-win .wc-lk-bbody,.mka-main'))e.scrollTop=e.scrollHeight},60)${end}` : '') +
      `</body></html>`;
  }

  const frames = [];
  function cell(w, h, cap, o) {
    const c = document.createElement('div');
    c.className = 'sh-cell';
    const f = document.createElement('iframe');
    f.className = 'sh-frame';
    f.title = cap;
    f.style.width = w + 'px';
    f.style.height = h + 'px';
    f.dataset.w = w;
    f.dataset.h = h;
    f.dataset.slot = o.slot;
    f.srcdoc = doc(o);
    const cp = document.createElement('div');
    cp.className = 'sh-cap';
    cp.textContent = cap;
    const box = document.createElement('div');
    box.className = 'sh-box';
    box.append(f);
    c.append(box, cp);
    stage.append(c);
    frames.push(f);
  }
  function fit() {
    if (cur.bare) {
      for (const f of frames) (f.style.transform = ''), (f.parentElement.style.width = f.dataset.w + 'px'), (f.parentElement.style.height = f.dataset.h + 'px');
      return;
    }
    const r = stage.getBoundingClientRect();
    const tw = frames.reduce((s, f) => s + +f.dataset.w, 0) + (frames.length - 1) * 24;
    const th = Math.max(...frames.map((f) => +f.dataset.h));
    const k = Math.min(1, (r.width - 16) / tw, (r.height - 50) / th);
    for (const f of frames) {
      f.style.transform = k < 1 ? `scale(${k})` : '';
      f.parentElement.style.width = +f.dataset.w * k + 'px';
      f.parentElement.style.height = +f.dataset.h * k + 'px';
    }
  }
  function show() {
    root.classList.toggle('is-bare', cur.bare);
    for (const b of document.querySelectorAll('#sh-var button')) b.setAttribute('aria-pressed', String(b.dataset.v === cur.v));
    for (const b of document.querySelectorAll('#sh-scr button')) b.setAttribute('aria-pressed', String(b.dataset.s === cur.s));
    note.innerHTML = cur.s === 'start' ? NOTES.start : NOTES[cur.v][cur.s];
    stage.innerHTML = '';
    frames.length = 0;
    const base = { variant: cur.v, scroll: !!cur.scroll };
    if (cur.s === 'phone') {
      cell(390, 844, 'Phone · overview', Object.assign({}, base, { view: 'p', screen: 'overview', slot: 'left' }));
      cell(390, 844, 'Phone · character page', Object.assign({}, base, { view: 'p', screen: 'page', char: cur.pc, tab: cur.pt, slot: 'right' }));
    } else {
      cell(1440, 900, 'Desktop 1440 × 900', Object.assign({}, base, { view: 'd', screen: cur.s, char: cur.c, tab: cur.t, slot: 'one' }));
    }
    fit();
  }
  function place() {
    const parts = [cur.s];
    if (cur.s === 'page' || cur.s === 'picker') parts.push(cur.c);
    if (cur.s === 'phone') parts.push(cur.pc);
    const h = '#' + parts.join('.') + (cur.bare ? '.bare' : '');
    try { if (location.hash !== h) history.replaceState(null, '', h); } catch (_) {}
  }
  function go(o) {
    Object.assign(cur, o);
    cur.scroll = false;
    place();
    show();
  }
  for (const b of document.querySelectorAll('#sh-var button')) b.onclick = () => go({ v: b.dataset.v });
  for (const b of document.querySelectorAll('#sh-scr button')) b.onclick = () => go({ s: b.dataset.s });
  window.addEventListener('message', (e) => {
    const to = e.data && e.data.mkGo;
    const from = frames.find((f) => f.contentWindow === e.source);
    if (!to || !from) return;
    if (cur.s === 'phone') {
      // Phone: the overview's card opens on the right; the right frame's own moves stay there.
      if (to.char) cur.pc = to.char;
      if (to.tab) cur.pt = to.tab;
      place();
      const right = frames.find((f) => f.dataset.slot === 'right');
      const screen = to.screen === 'overview' && from.dataset.slot === 'right' ? 'overview' : to.screen === 'picker' ? 'picker' : 'page';
      right.srcdoc = doc({ variant: cur.v, view: 'p', screen, char: cur.pc, tab: cur.pt, slot: 'right' });
      return;
    }
    go({ s: to.screen === 'start' ? 'start' : to.screen, c: to.char || cur.c, t: to.tab || (to.char && to.char !== cur.c ? 'stats' : cur.t) });
  });
  window.addEventListener('hashchange', () => { parse(); show(); });
  window.addEventListener('resize', fit);
  parse();
  if (!location.hash && window.innerWidth < 700) cur.s = 'phone';
  show();
})();
