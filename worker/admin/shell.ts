// The admin page's shell (stage 66, ADR 0157; rewritten in stage 105 after
// the drawing m9, ADR 0209): the helpers, the formats, the reads and the
// parts of a page. page.ts joins this with the other modules into one IIFE:
// SHELL_JS first, the views after it, the frame (frame.ts) last.
//
// How a page is drawn: a view is built of PARTS. A part names the paths of
// the API it shows; it draws itself when they are read, again when one of
// them has a new answer, and alone says that a read failed. So an open row,
// a typed text, the focus and the scroll position survive the minute's
// refresh: only what changed is drawn again, and `redraw` gives back the rest.
//
// Every text from the API goes in by textContent (`el` appends strings as
// text nodes); nothing is parsed as HTML. No style attributes (the CSP):
// widths are set by CSSOM. String.raw keeps the backslashes as written.

/**
 * The page's one byte formatter (stage 66, CR1, CR8): binary units, as the
 * Worker's limits are (1 MB = 1,048,576 bytes). `size` rounds for reading
 * ('50 MB', '1.5 GB'); `exactSize` is what a limit's field shows: the
 * largest unit that holds the value without loss, else bytes, so that
 * reading it back gives the same number.
 */
export const BYTES_JS = String.raw`
  function fmt(n) { return Number(n).toLocaleString('en-GB'); }
  var KIB = 1024;
  var MIB = 1048576;
  var GIB = 1073741824;
  var BYTE_UNITS = [[GIB, 'GB', 2], [MIB, 'MB', 1], [KIB, 'KB', 0]];
  function size(n) {
    n = Number(n);
    for (var i = 0; i < BYTE_UNITS.length; i++) {
      var u = BYTE_UNITS[i];
      var v = n / u[0];
      if (Math.abs(v) >= 1) return v.toLocaleString('en-GB', { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : u[2] }) + ' ' + u[1];
    }
    return fmt(n) + ' B';
  }
  function exactSize(n) {
    n = Number(n);
    for (var i = 0; i < BYTE_UNITS.length; i++) {
      var u = BYTE_UNITS[i];
      if (Math.abs(n) < u[0]) continue;
      var t = Number((n / u[0]).toFixed(3));
      if (t * u[0] === n) return t.toLocaleString('en-GB', { maximumFractionDigits: 3 }) + ' ' + u[1];
    }
    return fmt(n) + ' B';
  }
`;

export const SHELL_JS = String.raw`
  // --- The shell: elements ---
  /** name → {title, render(main), …}; no prototype, so #constructor names no view (S7). */
  var views = Object.create(null);
  function registerView(name, view) { views[name] = view; }

  var app = document.getElementById('app');
  var said = document.getElementById('said');

  /**
   * An element: attributes by name (class, a handler as onclick: function,
   * false or null leaves one out), then its children. A string child is text.
   */
  function el(tag, attrs) {
    var e = document.createElement(tag);
    setAll(e, attrs);
    for (var i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  /** An SVG element, its attributes set one by one (never parsed). */
  function svg(tag, attrs) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    setAll(e, attrs);
    for (var i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  function setAll(e, attrs) {
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    });
  }
  function add(e, kid) {
    if (kid === null || kid === undefined || kid === false || kid === true || kid === '') return;
    if (Array.isArray(kid)) kid.forEach(function (k) { add(e, k); });
    else e.append(kid instanceof Node ? kid : String(kid));
  }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function isEmpty(o) { return !o || Object.keys(o).length === 0; }

  // --- Formats ---
${BYTES_JS}  function plural(n, one, many) { return fmt(n) + ' ' + (n === 1 ? one : many || one + 's'); }
  function quoted(t) { return '“' + t + '”'; }
  function andList(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function capital(t) { t = String(t); return t.charAt(0).toUpperCase() + t.slice(1); }
  var DAY = 86400000;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function two(n) { return (n < 10 ? '0' : '') + n; }
  /** '16 Dec' in local time, with the year when it is not this one. */
  function localDay(ms) {
    var d = new Date(ms);
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + (d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear());
  }
  function localTime(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function utcText(ms) {
    var d = new Date(ms);
    return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' + two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()) + ' UTC';
  }
  /** 'YYYY-MM-DD' (a UTC day of the figures) → '16 Dec'. */
  function isoDay(iso) {
    var p = String(iso).split('-');
    return Number(p[2]) + ' ' + (MONTHS[Number(p[1]) - 1] || '') + (Number(p[0]) === new Date().getUTCFullYear() ? '' : ' ' + p[0]);
  }
  /** Whole local days from ms to now. */
  function daysAgo(ms) {
    var a = new Date(ms), b = new Date();
    return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);
  }
  var TIMES = {
    full: function (ms) { return localDay(ms) + ', ' + localTime(ms); },
    day: localDay,
    clock: localTime,
    ago: function (ms) {
      var s = Math.max(0, (Date.now() - ms) / 1000);
      if (s < 90) return 'just now';
      if (s < 3570) return Math.round(s / 60) + ' min ago';
      if (s < 86400) return Math.min(23, Math.round(s / 3600)) + ' h ago';
      return TIMES.seen(ms);
    },
    /** By day only: an account's last seen is renewed at most once a day (A30). */
    seen: function (ms) {
      if (!ms) return 'never';
      var d = daysAgo(ms);
      return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago';
    },
  };
  /** A time as how ('full', 'day', 'clock', 'ago', 'seen') says it, local; UTC on hover (A29). */
  function when(ms, how) {
    if (!ms) return el('span', null, TIMES.seen(0));
    return el('time', {
      datetime: new Date(ms).toISOString(),
      title: how === 'seen' ? localDay(ms) : how === 'full' ? utcText(ms) : TIMES.full(ms) + ' (' + utcText(ms) + ')',
      'data-t': how === 'ago' || how === 'seen' ? ms : null,
      'data-how': how,
    }, TIMES[how](ms));
  }
  /** Every '2 h ago' on the page, said again. */
  function tellTimes() {
    Array.prototype.forEach.call(document.querySelectorAll('time[data-t]'), function (t) {
      var text = TIMES[t.dataset.how](Number(t.dataset.t));
      if (t.textContent !== text) t.textContent = text;
    });
  }

  // --- The API ---
  var ERRORS = {
    not_found: 'it is not there any more',
    gone: 'it is deleted already',
    confirm_required: 'the name typed does not match',
    conflict: 'the account changed meanwhile; try again',
    forbidden: 'refused: reload the page and try again',
    bad_request: 'the server did not accept it',
    unavailable: 'the database did not answer',
    already_blocked: 'this is blocked already',
    no_image: 'there is no image to block any more',
  };
  var UNREACHED = 'the server could not be reached. Your admin login may have expired: reload the page';
  function fault(text, status, code) {
    var e = new Error(text);
    e.status = status;
    e.code = code || '';
    return e;
  }
  /** Every call: JSON back, null for 204; a failure rejects with words (A21, A23, A35). */
  function call(path, init) {
    return fetch(path, init).then(function (res) {
      if (res.status === 204) return null;
      return res.text().then(function (t) {
        var body;
        try { body = t ? JSON.parse(t) : null; } catch (e) { body = undefined; }
        if (res.ok) {
          // An expired Access login may answer with its own page instead.
          if (body === undefined) throw fault(UNREACHED, 0);
          return body;
        }
        var code = body && typeof body.error === 'string' ? body.error : '';
        throw fault(has(ERRORS, code) ? ERRORS[code] : 'the server answered ' + res.status, res.status, code);
      });
    }, function () { throw fault(UNREACHED, 0); });
  }
  function api(path) { return call(path, { headers: { Accept: 'application/json' } }); }
  /** A write: same origin, X-WC: 1, JSON. */
  function write(method, path, body) {
    return call(path, { method: method, headers: { 'Content-Type': 'application/json', 'X-WC': '1' }, body: JSON.stringify(body) });
  }
  function withNote(body, note) {
    if (note) body.note = note;
    return body;
  }

  // --- What is read: path → {v, at, err, busy, seq, text} ---
  var store = Object.create(null);
  /** An answer younger than this is shown without asking again when a page opens. */
  var FRESH_MS = 20000;
  function entry(path) {
    return store[path] || (store[path] = { v: undefined, at: 0, err: null, busy: false, seq: 0, text: '' });
  }
  /** The answer as text without its own clock, to see whether anything changed. */
  function textOf(v) { return JSON.stringify(v, function (k, x) { return k === 'now' ? undefined : x; }) || ''; }
  /** Reads a path; only the newest read of it counts. */
  function read(path) {
    var e = entry(path), mine = ++e.seq;
    e.busy = true;
    tellRead();
    return api(path).then(function (v) {
      if (mine !== e.seq) return;
      var text = textOf(v), changed = !!e.err || text !== e.text || e.v === undefined;
      e.v = v;
      e.text = text;
      e.at = Date.now();
      e.err = null;
      e.busy = false;
      arrived(path, changed);
    }, function (err) {
      if (mine !== e.seq) return;
      e.err = err;
      e.busy = false;
      arrived(path, true);
    });
  }
  function readAll(paths) {
    var seen = Object.create(null);
    paths.forEach(function (p) {
      if (seen[p]) return;
      seen[p] = true;
      read(p);
    });
  }

  // --- The parts of the page ---
  var parts = [];
  var redrawing = false;
  var waiting = [];
  var pressed = false;

  function want(path) {
    var e = entry(path);
    if (e.busy) return;
    if (redrawing ? e.v !== undefined || e.err : e.v !== undefined && !e.err && Date.now() - e.at < FRESH_MS) return;
    read(path);
  }
  /**
   * A part over some paths (a list, or a function that gives it):
   * build(answer, …) gives its content once all are read. o.frame(content)
   * wraps the loading, the fault and the content alike; o.soft builds at
   * once and gets the entries ({v, err}) instead of the answers.
   */
  function part(paths, build, o) {
    var p = { box: el('div', { class: 'part' }), paths: typeof paths === 'function' ? paths : function () { return paths; }, build: build, o: o || {}, drawn: false };
    parts.push(p);
    p.paths().forEach(want);
    drawPart(p);
    return p.box;
  }
  function failRow(text, paths) {
    var b = button('Try again', function () {
      b.disabled = true;
      readAll(paths);
    }, '', 'again:' + paths[0]);
    return el('div', { class: 'fail', role: 'alert' }, el('span', null, text), b);
  }
  function drawPart(p) {
    var paths = p.paths(), es = paths.map(entry), frame = p.o.frame || function (x) { return x; };
    var bad = paths.filter(function (x) { return entry(x).err; });
    var unread = es.filter(function (e) { return e.v === undefined; });
    var out;
    p.box.removeAttribute('aria-busy');
    if (!p.o.soft && unread.some(function (e) { return e.err; })) {
      p.drawn = false;
      out = frame(failRow('Could not read this: ' + unread.filter(function (e) { return e.err; })[0].err.message + '.', bad));
    } else if (!p.o.soft && unread.length) {
      // Another page of a list, another range: what is shown stays until the answer is here.
      p.box.setAttribute('aria-busy', 'true');
      if (p.drawn) return;
      out = frame(el('p', { class: 'row none' }, 'Loading…'));
    } else {
      try {
        out = p.build.apply(null, p.o.soft ? es : es.map(function (e) { return e.v; }));
        p.drawn = true;
        if (!p.o.soft && bad.length) out = [out, failRow('Not refreshed: ' + entry(bad[0]).err.message + '.', bad)];
      } catch (e) {
        console.error(e);
        out = frame(failRow('Could not show this: the answer was not as expected.', paths));
      }
    }
    p.box.replaceChildren();
    add(p.box, out);
  }
  function live() { return parts.filter(function (p) { return p.box.isConnected; }); }
  function livePaths() {
    var out = [];
    live().forEach(function (p) { p.paths().forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); }); });
    return out;
  }
  function arrived(path, changed) {
    if (!app.isConnected) return;
    if (path === STATS) tellEnv();
    if (changed) redraw(live().filter(function (p) { return p.paths().indexOf(path) >= 0; }));
    else live().forEach(function (p) { if (p.paths().indexOf(path) >= 0) p.box.removeAttribute('aria-busy'); });
    tellRead();
    if (path === REPORTS_PATH) tellBadge();
  }
  function byKey(key) { return app.querySelector('[data-k="' + CSS.escape(key) + '"]'); }
  /** Draws parts again; the focus, a field's caret and what stands on the screen stay. */
  function redraw(list) {
    if (!list.length) return;
    if (pressed) {
      // Not under a finger: a click whose button is replaced is lost.
      waiting = waiting.concat(list);
      return;
    }
    var f = document.activeElement, key = f && app.contains(f) ? f.dataset.k : '', caret = null;
    try { if (key && typeof f.selectionStart === 'number') caret = [f.selectionStart, f.selectionEnd]; } catch (e) { /* a field without a caret */ }
    var hold = null;
    if (window.scrollY > 0) {
      hold = app.querySelector('main .row[aria-expanded=true]');
      if (!hold || hold.getBoundingClientRect().bottom < 0) hold = Array.prototype.filter.call(app.querySelectorAll('main [data-k]'), function (x) { return x.getBoundingClientRect().top >= 0; })[0];
    }
    var holdKey = hold ? hold.dataset.k : '', top = hold ? hold.getBoundingClientRect().top : 0;
    redrawing = true;
    try { list.forEach(function (p) { if (p.box.isConnected) drawPart(p); }); } finally { redrawing = false; }
    // Only here, when nothing is half built, are the parts that went away forgotten.
    parts = live();
    drawPlots();
    redrawPop();
    if (key && !f.isConnected) {
      var again = byKey(key);
      if (again) {
        again.focus({ preventScroll: true });
        try { if (caret) again.setSelectionRange(caret[0], caret[1]); } catch (e) { /* the same */ }
      } else focusHead();
    }
    var held = holdKey && byKey(holdKey);
    if (held) window.scrollBy(0, held.getBoundingClientRect().top - top);
    showOpened();
  }
  function redrawAll() {
    pressed = false;
    live().forEach(function (p) { p.paths().forEach(want); });
    redraw(live());
  }
  /** Draws the part with this box again: after a press, so also under the finger; its new paths are read. */
  function redrawPart(box) {
    var p = live().filter(function (x) { return x.box === box; })[0];
    if (!p) return;
    p.paths().forEach(want);
    pressed = false;
    redraw([p]);
  }
  function focusHead() {
    var h = app.querySelector('main h1');
    if (h) h.focus({ preventScroll: true });
  }
  document.addEventListener('pointerdown', function () { pressed = true; }, true);
  function released() {
    // After the click that follows the release.
    setTimeout(function () {
      pressed = false;
      var list = waiting;
      waiting = [];
      redraw(list);
    }, 0);
  }
  document.addEventListener('pointerup', released, true);
  document.addEventListener('pointercancel', released, true);
  window.addEventListener('blur', released);
  /** After a write: what the page shows is read again, everything else when it is next opened. */
  function refresh() {
    Object.keys(store).forEach(function (p) { store[p].at = 0; });
    readAll(livePaths().concat([REPORTS_PATH]));
  }
`;
