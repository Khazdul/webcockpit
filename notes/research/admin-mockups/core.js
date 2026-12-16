/* Shared behaviour for the five admin mockups (stage 105): state, formats,
 * the info box, the confirmation, the graphs. No look: each mockup styles
 * the m-* classes itself. A mockup sets ADMIN_UI.render = () => {...} (it
 * draws the whole page from state) and calls ADMIN_UI.start(). */
(function () {
  const A = window.ADMIN;
  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'html') e.innerHTML = v; // the mockup's own icons only
      else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...kids.flat(9).filter((k) => k !== null && k !== undefined && k !== false));
    return e;
  };
  const num = (n) => Number(n).toLocaleString('en-GB');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const date = (t) => { const d = new Date(t); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; };
  const time = (t) => new Date(t).toISOString().slice(11, 16);
  const size = (b) => (b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : b >= 1048576 ? Math.round(b / 1048576) + ' MB' : Math.round(b / 1024) + ' KB');
  const unit = (v, u) => (u === 'b' ? size(v) : u === 'h' ? num(v) + ' h' : num(v));
  const ago = (t) => { const h = (A.now - t) / 3600e3; return h < 0.1 ? 'just now' : h < 24 ? Math.max(1, Math.round(h)) + ' h ago' : h < 48 ? 'yesterday' : Math.round(h / 24) + ' days ago'; };
  const seen = (d) => (d === 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago');
  const flag = (k) => A.flags.find((f) => f.key === k);
  /** The flags that are off and that this one needs (it has no effect then). */
  const blockedBy = (f) => [...new Set(f.needs.map(flag).flatMap((n) => (n.on ? blockedBy(n) : [n])))];

  // --- the route: #view or #view-item (plain names only)
  const route = () => { const h = location.hash.slice(1); const i = h.indexOf('--'); return i < 0 ? { view: h, item: '' } : { view: h.slice(0, i), item: h.slice(i + 2) }; };
  const go = (view, item) => { location.hash = item ? view + '--' + item : view; };

  // --- one open popover at a time: hover (mouse), press (touch, mouse), focus + Enter (keys), Esc closes
  let pop = null;
  function closePop() { if (pop) { pop.box.remove(); pop.btn.setAttribute('aria-expanded', 'false'); pop = null; } }
  function openPop(btn, build, pinned) {
    if (pop && pop.btn === btn) { pop.pinned = pop.pinned || pinned; return; }
    closePop();
    const box = el('div', { class: 'm-pop', role: 'dialog', 'aria-label': btn.getAttribute('aria-label') }, build());
    document.body.append(box);
    btn.setAttribute('aria-expanded', 'true');
    const b = btn.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    if (vw < 600) box.classList.add('is-sheet'); // the phone: along the bottom edge (style .m-pop.is-sheet)
    else {
      const r = box.getBoundingClientRect();
      const left = Math.max(8, Math.min(b.left - 12, vw - r.width - 8));
      const below = b.bottom + 8 + r.height <= vh;
      box.style.left = left + 'px';
      box.style.top = Math.max(8, below ? b.bottom + 8 : b.top - r.height - 8) + 'px';
    }
    pop = { box, btn, pinned };
    let t;
    const leave = () => { t = setTimeout(() => { if (pop && pop.box === box && !pop.pinned) closePop(); }, 180); };
    const stay = () => clearTimeout(t);
    box.addEventListener('mouseenter', stay); box.addEventListener('mouseleave', leave);
    btn.onmouseleave = leave; btn.onmouseenter = stay;
  }
  /** An info button; build() gives the box's content. */
  function info(label, build, icon) {
    const b = el('button', { type: 'button', class: 'm-info', 'aria-label': label, 'aria-expanded': 'false', html: icon || '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M8 7.2v4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="8" cy="4.9" r=".9" fill="currentColor"/></svg>' });
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') setTimeout(() => { if (b.matches(':hover')) openPop(b, build, false); }, 120); });
    b.addEventListener('click', (e) => { e.stopPropagation(); if (pop && pop.btn === b && pop.pinned) closePop(); else openPop(b, build, true); });
    return b;
  }
  document.addEventListener('pointerdown', (e) => { if (pop && !pop.box.contains(e.target) && !pop.btn.contains(e.target)) closePop(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (pop) { const b = pop.btn; closePop(); b.focus(); } else closeAsk(); } });

  /** The info box of a flag: what it does on and off, the stored data, turning it on again, the danger. */
  function flagInfo(f) {
    const row = (k, v, c) => v && el('div', { class: 'm-fi-row ' + (c || '') }, el('dt', {}, k), el('dd', {}, v));
    const bl = blockedBy(f);
    return el('div', { class: 'm-fi' },
      el('h4', {}, f.name),
      el('dl', {},
        row('On', f.whenOn, 'is-on' + (f.on ? ' is-now' : '')), row('Off', f.whenOff, 'is-off' + (f.on ? '' : ' is-now')),
        row('Stored data', f.stored), row('Turned on again', f.back), row('Watch out', f.danger, 'is-danger'),
        f.needs.length ? row('Needs', f.needs.map((k) => flag(k).name).join(', ') + (bl.length ? '. Off now: ' + bl.map((x) => x.name).join(', ') + ', so this has no effect.' : '.')) : null),
      el('p', { class: 'm-fi-foot' }, (f.on === f.def ? 'Same as the built-in default.' : 'Set by you. The built-in default is ' + (f.def ? 'on' : 'off') + '.') + ' Name in the log: ' + f.key + '.'));
  }
  const flagInfoButton = (f, icon) => info('What ' + f.name + ' does', () => flagInfo(f), icon);
  /** A switch; turning off a flag with risk 1 or 2 asks first. */
  function flagSwitch(f) {
    return el('button', { type: 'button', role: 'switch', class: 'm-switch' + (f.on ? ' is-on' : ''), 'aria-checked': String(f.on), 'aria-label': f.name, onclick: () => {
      const set = () => { f.on = !f.on; logIt('Features', 'Turned ' + (f.on ? 'on ' : 'off ') + f.name); toast(f.name + (f.on ? ' is on.' : ' is off.')); ui.render(); };
      if (f.on && f.risk) ask({ title: 'Turn off ' + f.name + '?', text: f.whenOff + (f.danger ? ' ' + f.danger : ''), ok: 'Turn off', danger: f.risk === 2, run: set });
      else set();
    } }, el('i', {}));
  }
  const logIt = (kind, text, note) => A.log.unshift({ ts: A.now, kind, text, note: note || '' });

  // --- the confirmation: .m-veil > .m-ask
  let veil = null, back = null;
  function closeAsk() { if (veil) { veil.remove(); veil = null; if (back && back.isConnected) back.focus(); } }
  function ask(o) {
    closePop(); closeAsk(); back = document.activeElement;
    const note = el('input', { type: 'text', id: 'm-note', class: 'm-field' });
    const typed = o.typed && el('input', { type: 'text', id: 'm-typed', class: 'm-field', autocomplete: 'off', oninput: () => { ok.disabled = typed.value !== o.typed; } });
    const ok = el('button', { type: 'button', class: 'm-btn is-primary' + (o.danger ? ' is-danger' : ''), disabled: !!o.typed, onclick: () => { const n = note.value; closeAsk(); o.run(n); } }, o.ok);
    veil = el('div', { class: 'm-veil', onclick: (e) => { if (e.target === veil) closeAsk(); } },
      el('div', { class: 'm-ask', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title }, el('h3', {}, o.title), el('p', {}, o.text),
        typed && el('label', { for: 'm-typed' }, 'Type ' + o.typed + ' to confirm', typed), el('label', { for: 'm-note' }, 'Note for the log (optional)', note),
        el('div', { class: 'm-ask-btns' }, el('button', { type: 'button', class: 'm-btn', onclick: closeAsk }, 'Cancel'), ok)));
    document.body.append(veil); (typed || note).focus();
  }
  function toast(text) { document.querySelectorAll('.m-toast').forEach((t) => t.remove()); const t = el('div', { class: 'm-toast', role: 'status' }, text); document.body.append(t); setTimeout(() => t.remove(), 2600); }

  /** act('hide'|'restore'|'dismiss'|'remove', report or hidden item) and act('suspend'|'unsuspend'|'logout'|'deleteAccount', account). */
  function act(what, it) {
    const [ok, title, text] = A.actions[what];
    const name = it.title ? (it.kind === 'Log' ? '“' + it.title + '”' : 'the ' + it.kind.toLowerCase() + ' ' + it.title) : it.name;
    const danger = what === 'remove' || what === 'deleteAccount';
    ask({ title: title.replace('%s', name), text, ok, danger, typed: what === 'deleteAccount' ? it.name : null, run: (note) => {
      const drop = (l) => { const i = l.indexOf(it); if (i >= 0) l.splice(i, 1); };
      const done = { hide: 'Hid ', restore: 'Showed again ', dismiss: 'Dismissed the reports on ', remove: 'Deleted ', suspend: 'Suspended ', unsuspend: 'Restored ', logout: 'Logged out everywhere: ', deleteAccount: 'Deleted the account ' }[what] + name;
      if (['hide', 'restore', 'dismiss', 'remove'].includes(what)) {
        if (what === 'hide' || (what === 'dismiss' && it.state === 'hidden')) A.hidden.unshift({ id: it.id + 'h', kind: it.kind, title: it.title, by: it.by, when: A.now, who: what === 'hide' ? 'Hidden by you' : it.why, note });
        drop(A.reports); drop(A.hidden);
      }
      if (what === 'suspend') it.state = 'suspended';
      if (what === 'unsuspend') it.state = 'active';
      if (what === 'logout') it.logins = 0;
      logIt(it.title ? 'Moderation' : 'Accounts', done, note);
      if (what === 'deleteAccount') { drop(A.accounts); toast(done + '.'); go('accounts'); ui.render(); return; }
      toast(done + '.'); ui.render();
    } });
  }
  const accountByName = (n) => A.accounts.find((a) => a.name === n);

  // --- graphs: plain SVG, styled by class (.m-line, .m-area, .m-bar, .m-axis); points [{t, v}]
  const NS = 'http://www.w3.org/2000/svg';
  const s = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  /** chart({points, kind: 'line'|'bars', w, h, unit, axis: bool, label}) → a figure with hover values. Extra series: more: [{points, cls}]. */
  function chart(o) {
    const w = o.w || 320, h = o.h || 96, L = o.axis ? 34 : 2, B = o.axis ? 18 : 2, T = 6, P = o.points, all = P.concat(...(o.more || []).map((m) => m.points));
    const max = Math.max(1, ...all.map((p) => p.v)) * 1.08, iw = w - L - 2, ih = h - T - B;
    const x = (i) => L + (P.length < 2 ? 0 : (i / (P.length - 1)) * iw), y = (v) => T + ih - (v / max) * ih;
    const g = s('svg', { viewBox: '0 0 ' + w + ' ' + h, width: '100%', class: 'm-chart', role: 'img', 'aria-label': o.label || '' });
    if (o.axis) {
      for (const f of [0, 0.5, 1]) { const v = Math.round((max / 1.08) * f * 10) / 10; g.append(s('line', { x1: L, x2: w - 2, y1: y(v), y2: y(v), class: 'm-grid' })); const t = s('text', { x: L - 5, y: y(v) + 3.5, 'text-anchor': 'end', class: 'm-axis' }); t.textContent = o.unit === 'b' ? Math.round(v / 1048576) + 'M' : Number.isInteger(v) ? v : v.toFixed(1); g.append(t); }
      [0, Math.floor((P.length - 1) / 2), P.length - 1].forEach((i, k) => { const t = s('text', { x: x(i), y: h - 4, 'text-anchor': ['start', 'middle', 'end'][k], class: 'm-axis' }); t.textContent = o.hours ? time(P[i].t) : date(P[i].t); g.append(t); });
    }
    const path = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1)).join('');
    if (o.kind === 'bars') { const bw = iw / P.length; P.forEach((p, i) => { const top = y(p.v); g.append(s('rect', { x: L + i * bw + bw * 0.14, width: bw * 0.72, y: top, height: Math.max(0, T + ih - top), class: 'm-bar' + (i === P.length - 1 ? ' is-today' : '') })); }); }
    else { g.append(s('path', { d: path(P) + 'L' + x(P.length - 1) + ' ' + (T + ih) + 'L' + L + ' ' + (T + ih) + 'Z', class: 'm-area' }), s('path', { d: path(P), class: 'm-line', fill: 'none' })); (o.more || []).forEach((m) => g.append(s('path', { d: path(m.points), class: 'm-line ' + (m.cls || 'is-2'), fill: 'none' }))); }
    const mx = (i) => (o.kind === 'bars' ? L + ((i + 0.5) * iw) / P.length : x(i));
    const mark = s('line', { y1: T, y2: T + ih, x1: 0, x2: 0, class: 'm-mark', visibility: 'hidden' }); g.append(mark);
    const out = el('figcaption', { class: 'm-read' });
    const rest = () => { const p = P[P.length - 1]; out.textContent = (o.hours ? 'Now ' : 'Today so far ') + unit(p.v, o.unit); mark.setAttribute('visibility', 'hidden'); };
    g.addEventListener('pointermove', (e) => { const r = g.getBoundingClientRect(); const i = Math.max(0, Math.min(P.length - 1, o.kind === 'bars' ? Math.floor((((e.clientX - r.left) / r.width) * w - L) / iw * P.length) : Math.round((((e.clientX - r.left) / r.width) * w - L) / iw * (P.length - 1)))); mark.setAttribute('x1', mx(i)); mark.setAttribute('x2', mx(i)); mark.setAttribute('visibility', 'visible'); out.textContent = (o.hours ? time(P[i].t) : date(P[i].t)) + ' ' + unit(P[i].v, o.unit); });
    g.addEventListener('pointerleave', rest); rest();
    return el('figure', { class: 'm-fig' }, g, o.read === false ? null : out);
  }
  /** Online (and playing) over the last 24 hours. */
  const onlineChart = (o) => chart({ points: A.online24.map((p) => ({ t: p.t, v: p.online })), more: [{ points: A.online24.map((p) => ({ t: p.t, v: p.playing })), cls: 'is-2' }], hours: true, label: 'Online and playing, the last 24 hours', unit: 'n', ...o });
  /** What needs a look now: [{text, view}] (open reports, flags without effect). */
  const attention = () => [
    A.reports.length && { text: A.reports.length + (A.reports.length === 1 ? ' report waits' : ' reports wait') + ' for a decision', view: 'reports' },
    ...A.flags.filter((f) => f.on && blockedBy(f).length).map((f) => ({ text: f.name + ' has no effect: ' + blockedBy(f).map((b) => b.name).join(' and ') + ' is off', view: 'features' })),
  ].filter(Boolean);

  const ui = { el, num, size, unit, date, time, ago, seen, flag, blockedBy, route, go, info, flagInfo, flagInfoButton, flagSwitch, ask, act, toast, closePop, accountByName, chart, onlineChart, attention, render() {}, start() { addEventListener('hashchange', () => { closePop(); closeAsk(); ui.render(); scrollTo(0, 0); }); ui.render(); } };
  window.ADMIN_UI = ui;
})();
