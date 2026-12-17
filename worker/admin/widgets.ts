// What the admin page's views are made of (stage 105, ADR 0209, the drawing
// m9): icons, buttons, rows that unfold in place (one open at a time per
// page), lists, the info box, the confirmation and the line after an action.

export const WIDGETS_JS = String.raw`
  // --- Icons: 24 by 24, a line of 1.7, round ends, no fill ---
  var ICONS = {
    overview: [['rect', { x: 4, y: 4, width: 7, height: 9, rx: 1.5 }], ['rect', { x: 14, y: 4, width: 6, height: 5.5, rx: 1.5 }], ['rect', { x: 4, y: 16, width: 7, height: 4, rx: 1.5 }], ['rect', { x: 14, y: 12.5, width: 6, height: 7.5, rx: 1.5 }]],
    reports: 'M6 21V4.5h11.5l-2.5 4 2.5 4H6',
    hidden: 'M9.9 6.3A9 9 0 0 1 12 6c4 0 7 2.5 9 6a15 15 0 0 1-2.6 3.3M6.3 7.7A14 14 0 0 0 3 12c2 3.5 5 6 9 6a9 9 0 0 0 4.5-1.2M10 10.1a2.8 2.8 0 0 0 3.9 3.9M4.5 4.5l15 15',
    images: [['rect', { x: 3.5, y: 5, width: 17, height: 14, rx: 2 }], ['circle', { cx: 8.7, cy: 9.8, r: 1.5 }], ['path', { d: 'm4 17 4.5-4 3 2.5 4-4.5 5 5' }]],
    accounts: [['circle', { cx: 12, cy: 8, r: 3.7 }], ['path', { d: 'M4.5 20c.6-4 3.6-6 7.5-6s6.9 2 7.5 6' }]],
    numbers: 'M5 20v-6M10 20V9M15 20v-8M20 20V4',
    features: [['path', { d: 'M4 7.5h9M18.5 7.5H20M4 16.5h1.5M11 16.5h9' }], ['circle', { cx: 15.7, cy: 7.5, r: 2.5 }], ['circle', { cx: 8.3, cy: 16.5, r: 2.5 }]],
    limits: [['path', { d: 'M5.6 18.5a9 9 0 1 1 12.8 0M12 13l4-4.5' }], ['circle', { cx: 12, cy: 13, r: 1.2 }]],
    log: 'M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.2 6.5h.1M4.2 12h.1M4.2 17.5h.1',
    more: [['path', { d: 'M5.5 12h.1M12 12h.1M18.5 12h.1', 'stroke-width': 2.8 }]],
    sun: [['circle', { cx: 12, cy: 12, r: 4 }], ['path', { d: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4' }]],
    moon: 'M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2z',
    down: 'm5 9 7 7 7-7',
    right: 'm9 5 7 7-7 7',
    warn: 'M12 4 21 19.5H3zM12 10v4.5M12 17v.1',
    check: 'm5 12.5 4.5 4.5L19 7.5',
    again: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3.5v4h-4',
    info: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 11v5.5' }], ['path', { d: 'M12 7.5v.1', 'stroke-width': 2.4 }]],
    up: 'M12 19V5M6 11l6-6 6 6',
    sink: 'M12 5v14M6 13l6 6 6-6',
  };
  function icon(name, n, cls) {
    var i = ICONS[name], s = svg('svg', { viewBox: '0 0 24 24', width: n, height: n, 'aria-hidden': 'true', class: 'i' });
    (typeof i === 'string' ? [['path', { d: i }]] : i).forEach(function (x) { s.append(svg(x[0], x[1])); });
    return el('span', { class: cls || null }, s);
  }
  function sr(text) { return el('span', { class: 'sr' }, text); }

  /** key: what names the button after the page is drawn again (the focus goes back to it). */
  function button(text, run, cls, key, label) {
    return el('button', { type: 'button', class: 'btn ' + (cls || ''), 'data-k': key || null, 'aria-label': label || null, onclick: run }, text);
  }
  function linkish(text, run, key, label) {
    return el('button', { type: 'button', class: 'linkish', 'data-k': key || null, 'aria-label': label || null, onclick: run }, text);
  }
  function link(hash, cls) {
    return el('a', { href: hash, class: cls || null, 'data-k': 'to:' + hash }, Array.prototype.slice.call(arguments, 2));
  }
  function hashOf(place, key) {
    return '#' + place + (key ? '/' + String(key).split('/').map(encodeURIComponent).join('/') : '');
  }
  function accountLink(name) { return name ? link(hashOf('accounts', name), '', name) : el('span', null, 'an account that is gone'); }
  /** A published log as the admin sees it, hidden or not, in its own tab. */
  function watchLink(id, text) {
    return el('a', { href: '/r/' + encodeURIComponent(id) + '?admin', target: '_blank', rel: 'noopener noreferrer', 'data-k': 'watch:' + id }, text);
  }

  // --- Rows ---
  function cell(text, cls, title) { return el('span', { class: 'c ' + (cls || ''), title: title || null }, text); }
  function detail(cls) { return el('span', { class: 'd ' + (cls || '') }, Array.prototype.slice.call(arguments, 1)); }
  /** A row's line: its name, a quiet detail (under the name on the phone), then cells at the right. */
  function line(name, more, cells) {
    return [
      el('span', { class: 'tx' }, el('span', { class: 'nm' }, typeof name === 'string' ? el('span', { class: 't' }, name) : name), more && (more instanceof Node ? more : detail('', more))),
      cells,
    ];
  }
  function plain(name, more, cells, cls) { return el('div', { class: 'item' }, el('div', { class: 'row ' + (cls || '') }, line(name, more, cells))); }
  /** A row that does not unfold, among rows that do. */
  function flat(name, more, cells) { return plain(name, more, [cells, el('span', { class: 'nochev' })]); }
  function none(text) { return el('div', { class: 'item' }, el('p', { class: 'row none' }, text)); }

  var opened = '';
  var uid = 0;
  /** A row that unfolds in place; opening it folds the page's other open one. key is the address's last part. */
  function fold(key, name, more, cells, build) {
    var b = el('button', { type: 'button', class: 'row', 'aria-expanded': 'false', 'data-k': 'row:' + key, onclick: function () {
      var on = b.getAttribute('aria-expanded') === 'true', y = b.getBoundingClientRect().top;
      Array.prototype.forEach.call(app.querySelectorAll('main .row[aria-expanded=true]'), function (x) {
        x.setAttribute('aria-expanded', 'false');
        x.removeAttribute('aria-controls');
        x.nextSibling.remove();
      });
      setOpened(on ? '' : key);
      if (!on) {
        unfold('is-new');
        drawPlots();
      }
      // The pressed row stays under the finger.
      window.scrollBy(0, b.getBoundingClientRect().top - y);
    } }, line(name, more, cells), icon('down', 16, 'chev'));
    var box = el('div', { class: 'item' }, b);
    function unfold(cls) {
      var body = el('div', { class: 'body ' + (cls || ''), id: 'open-' + ++uid }, build());
      b.setAttribute('aria-expanded', 'true');
      b.setAttribute('aria-controls', body.id);
      box.append(body);
    }
    if (opened === key) unfold();
    return box;
  }
  /** A heading with the names of the columns, then the rows in one panel. */
  function list(title, heads, rows, cls) {
    return el('section', { class: 'list ' + (cls || '') }, (title || heads) && el('div', { class: 'cap' }, el('h2', null, title), heads), el('div', { class: 'panel' }, rows));
  }
  /** Pairs [name, content…]; a falsy pair is left out. */
  function facts(rows) {
    return el('dl', { class: 'facts' }, rows.filter(Boolean).map(function (r) { return [el('dt', null, r[0]), el('dd', null, r.slice(1))]; }));
  }
  function meter(name, used, limit) {
    var pct = limit > 0 ? (100 * used) / limit : used > 0 ? 100 : 0;
    var fill = el('i');
    fill.style.width = (used > 0 ? Math.min(100, Math.max(1, pct)) : 0).toFixed(1) + '%';
    return el('div', { class: 'meter' + (pct >= 95 ? ' is-near' : ''), role: 'meter', 'aria-label': name, 'aria-valuemin': 0, 'aria-valuemax': limit, 'aria-valuenow': Math.min(used, limit) }, fill);
  }

  // --- One info box at a time: hover (a mouse), press (touch and mouse), Enter (keys); Esc closes ---
  var pop = null;
  var narrow = window.matchMedia('(max-width: 699px)');
  function closePop(back) {
    if (!pop) return;
    var p = pop, b = byKey(p.key);
    pop = null;
    var inside = p.box.contains(document.activeElement);
    p.box.remove();
    if (b) b.setAttribute('aria-expanded', 'false');
    if (b && (back || inside)) b.focus({ preventScroll: true });
  }
  function openPop(b, build, pinned, keys) {
    var key = b.dataset.k;
    if (pop && pop.key === key) {
      pop.pinned = pop.pinned || pinned;
      if (keys) pop.inner.focus();
      return;
    }
    closePop();
    var sheet = narrow.matches;
    var inner = el('div', { class: 'pop-in', tabindex: '-1' }, el('div', null, build()), sheet && button('Close', function () { closePop(true); }, 'pop-x'));
    var box = el('div', { class: 'pop' + (sheet ? ' is-sheet' : ''), role: 'dialog', 'aria-label': b.getAttribute('aria-label'), 'aria-modal': sheet ? 'true' : null },
      sheet && el('div', { class: 'scrim', onclick: function () { closePop(true); } }), inner);
    document.body.append(box);
    b.setAttribute('aria-expanded', 'true');
    pop = { box: box, inner: inner, key: key, build: build, sheet: sheet, pinned: pinned, timer: 0 };
    placePop(b);
    box.addEventListener('mouseenter', stayPop);
    box.addEventListener('mouseleave', leavePop);
    box.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      // The sheet keeps the focus; the box beside its button gives it back.
      if (sheet) keepFocus(e, box);
      else { e.preventDefault(); nextInside(e, box) || closePop(true); }
    });
    if (keys || sheet) inner.focus({ preventScroll: true });
  }
  function placePop(b) {
    if (pop.sheet) return;
    var box = pop.box, r = b.getBoundingClientRect(), w = box.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    box.style.left = Math.max(8, Math.min(r.left - 12, vw - w.width - 8)) + 'px';
    // Under the button, over it, or where it fits beside neither.
    var y = r.bottom + 8 + w.height <= vh ? r.bottom + 8 : r.top - w.height - 8 >= 8 ? r.top - w.height - 8 : Math.max(8, vh - w.height - 8);
    box.style.top = y + 'px';
  }
  /** The open box after the page was drawn again: its content anew when that says something else; gone with its button. */
  function redrawPop() {
    if (!pop) return;
    var b = byKey(pop.key);
    if (!b) { closePop(); return; }
    var was = pop.inner.firstChild, now = el('div', null, pop.build());
    if (was.isEqualNode(now)) return;
    var f = document.activeElement, key = was.contains(f) ? f.dataset.k : null;
    was.replaceWith(now);
    placePop(b);
    if (key === null) return;
    var again = key && now.querySelector('[data-k="' + CSS.escape(key) + '"]');
    (again || pop.inner).focus({ preventScroll: true });
  }
  function stayPop() { if (pop) clearTimeout(pop.timer); }
  function leavePop() {
    var p = pop;
    if (!p) return;
    clearTimeout(p.timer);
    p.timer = setTimeout(function () { if (pop === p && !p.pinned) closePop(); }, 180);
  }
  /** An info button; build() gives the box's content each time it opens. */
  function info(key, label, build) {
    var k = 'info:' + key;
    var b = el('button', { type: 'button', class: 'info', 'data-k': k, 'aria-label': label, 'aria-haspopup': 'dialog', 'aria-expanded': String(!!pop && pop.key === k) }, icon('info', 18));
    b.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse') return;
      if (pop && pop.key === k) stayPop();
      setTimeout(function () { if (b.isConnected && b.matches(':hover') && !(pop && pop.pinned)) openPop(b, build, false); }, 120);
    });
    b.addEventListener('pointerleave', function () { if (pop && pop.key === k) leavePop(); });
    b.addEventListener('click', function (e) {
      if (pop && pop.key === k && pop.pinned) closePop();
      else openPop(b, build, true, e.detail === 0);
    });
    return b;
  }
  document.addEventListener('pointerdown', function (e) {
    if (pop && !pop.box.contains(e.target) && !(e.target.closest && e.target.closest('[data-k="' + CSS.escape(pop.key) + '"]'))) closePop();
  });

  function focusables(box) {
    return Array.prototype.filter.call(box.querySelectorAll('a[href], button, input, select'), function (x) { return !x.disabled; });
  }
  /** Tab inside a box that keeps the focus. */
  function keepFocus(e, box) {
    var f = focusables(box), i = f.indexOf(document.activeElement);
    e.preventDefault();
    if (f.length) f[i < 0 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  }
  function nextInside(e, box) {
    var f = focusables(box), t = f[f.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1)];
    if (t) t.focus();
    return !!t;
  }

  // --- The confirmation ---
  var dialog = null;
  /**
   * Asks first. o: {title, body: [nodes or texts], typed?: what must be typed,
   * typedLabel, fold?: compare without case, noNote?, ok, danger?,
   * run(note, typed) → Promise, done: the line after it, after?()}. The page is inert meanwhile;
   * a refusal stays in the box with its reason.
   */
  function ask(o) {
    closePop();
    closeAsk();
    var from = document.activeElement && app.contains(document.activeElement) ? document.activeElement.dataset.k : '';
    var busy = false;
    var note = el('input', { type: 'text', name: 'note', maxlength: 500, class: 'field', autocomplete: 'off' });
    var typed = o.typed ? el('input', { type: 'text', name: 'confirm', class: 'field', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', oninput: check }) : null;
    var err = el('p', { class: 'ask-err', role: 'alert' });
    var cancel = button('Cancel', function () { closeAsk(); });
    var ok = button(o.ok, go, 'is-primary' + (o.danger ? ' is-danger' : ''));
    var title = el('h2', { id: 'ask-title' }, o.title);
    var box = el('div', { class: 'ask', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ask-title' },
      title,
      o.body.map(function (b) { return b instanceof Node ? b : el('p', null, b); }),
      typed && el('label', null, o.typedLabel, typed),
      !o.noNote && el('label', null, 'Note for the log (optional)', note),
      err,
      el('div', { class: 'ask-btns' }, cancel, ok));
    var veil = el('div', { class: 'veil', onclick: function (e) { if (e.target === veil && !busy) closeAsk(); } }, box);
    veil.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') keepFocus(e, box);
      else if (e.key === 'Escape' && !busy) { e.stopPropagation(); closeAsk(); }
      else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !ok.disabled) { e.preventDefault(); go(); }
    });
    function matches() {
      if (!typed) return true;
      var v = typed.value.trim();
      return o.fold ? v.toLowerCase() === o.typed.toLowerCase() : v === o.typed;
    }
    function check() { ok.disabled = busy || !matches(); }
    function go() {
      if (busy || !matches()) return;
      busy = true;
      cancel.disabled = true;
      err.textContent = '';
      check();
      o.run(note.value.trim(), typed ? typed.value.trim() : undefined).then(function () {
        closeAsk();
        say(o.done);
        if (o.after) o.after();
        refresh();
      }, function (e) {
        busy = false;
        cancel.disabled = false;
        err.textContent = 'Could not do it: ' + e.message + '.';
        check();
      });
    }
    check();
    dialog = { veil: veil, from: from };
    app.inert = true;
    document.body.append(veil);
    (typed || (o.noNote ? (o.danger ? cancel : ok) : note)).focus();
  }
  function closeAsk() {
    if (!dialog) return;
    var d = dialog;
    dialog = null;
    d.veil.remove();
    app.inert = false;
    var b = d.from && byKey(d.from);
    if (b) b.focus({ preventScroll: true });
    else if (d.from) focusHead();
  }
  /** The row acted on leaves the page: it is not open any more, and the focus goes to the page's head. */
  function leaveRow() {
    setOpened('');
    focusHead();
  }

  var sayTimer = 0;
  /** The line after an action; a fault stays longer. */
  function say(text, bad) {
    clearTimeout(sayTimer);
    said.replaceChildren(el('span', { class: 'toast' + (bad ? ' is-bad' : '') }, text));
    sayTimer = setTimeout(function () { said.replaceChildren(); }, bad ? 12000 : 4000);
  }
`;
