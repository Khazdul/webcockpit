// The admin page's graphs (stage 66, ADR 0157; redrawn in stage 105 after
// m9): bars or lines as SVG, drawn by the page itself.
//
// A model is {title, kind: 'bars' | 'line', xs: [{axis, label, partial?,
// est?}], series: [{name, vals}], f(value) → text, say?(i) → text, pos?(i) →
// 0…1, brk?(i): a gap before i}. A series with app: true is the desktop
// app's part of the first: a line of its own, or the foot of each bar. A
// missing figure is null: a gap in a line, no bar, 'no figure' in words. The
// figure under the pointer, or under the arrow keys, is said in a line beside
// the graph; `tableOf` has them all.
// A graph is drawn once its width is known, so that its texts keep their size.

export const CHARTS_JS = String.raw`
  // --- Graphs ---
  function numOf(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  function r1(v) { return Math.round(v * 10) / 10; }
  /** A step that reads well at or above raw: 1, 2, 3, 4, 5, 6, 8 or 10 × 10^n. */
  function stepOf(raw) {
    if (!(raw > 0)) return 1;
    var p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p;
    return [1, 2, 3, 4, 5, 6, 8, 10].filter(function (x) { return f <= x + 1e-9; })[0] * p;
  }
  /** Ticks from 0 to a round top at or above max, about n steps; sizes in round steps of their largest unit. */
  function ticksOf(max, n, bytes) {
    var unit = !bytes ? 1 : max >= GIB ? GIB : max >= MIB ? MIB : max >= KIB ? KIB : 1;
    var step = Math.max(stepOf(max / unit / n), bytes && unit > 1 ? 0 : 1), t = [];
    for (var i = 0; i <= Math.max(1, Math.ceil(max / unit / step - 1e-9)); i++) t.push(i * step * unit);
    return t;
  }

  /** The SVG of a model, w by h; bare: the small line of a row, without axes. → {svg, x(i), n, mark(i)} */
  function drawGraph(m, w, h, bare) {
    var n = m.xs.length, max = 0;
    m.series.forEach(function (s) { s.vals.forEach(function (v) { if (v !== null && v > max) max = v; }); });
    var ticks = ticksOf(max > 0 ? max : 1, h > 150 ? 4 : 2, m.f === size), top = bare ? (max || 1) * 1.08 : ticks[ticks.length - 1];
    var labels = ticks.map(m.f);
    var L = bare ? 1 : 8 + 6.8 * Math.max.apply(null, labels.map(function (t) { return t.length; })), R = bare ? 1 : 2, T = bare ? 2 : 7, B = bare ? 2 : 20;
    var iw = Math.max(10, w - L - R), ih = h - T - B, bars = m.kind === 'bars' && !bare;
    function X(i) { return L + iw * (bars ? (i + 0.5) / n : m.pos ? m.pos(i) : n < 2 ? 1 : i / (n - 1)); }
    function Y(v) { return T + ih - (v / top) * ih; }
    var g = svg('svg', { viewBox: '0 0 ' + w + ' ' + h, width: w, height: h, class: 'chart' + (bars ? ' bars' : ''), role: bare ? null : 'img', 'aria-label': bare ? null : m.title, 'aria-hidden': bare ? 'true' : null });
    if (!bare) {
      ticks.forEach(function (t, i) {
        g.append(svg('line', { x1: L, x2: w - R, y1: r1(Y(t)), y2: r1(Y(t)), class: 'grid' }), svg('text', { x: L - 6, y: r1(Y(t) + 4), 'text-anchor': 'end', class: 'axis' }, labels[i]));
      });
      var at = n < 3 ? (n < 2 ? [0] : [0, n - 1]) : [0, Math.floor((n - 1) / 2), n - 1];
      at.forEach(function (i, k) {
        var a = n < 2 ? 'middle' : k === 0 ? 'start' : k === at.length - 1 ? 'end' : 'middle';
        g.append(svg('text', { x: r1(a === 'start' ? L : a === 'end' ? w - R : X(i)), y: h - 4, 'text-anchor': a, class: 'axis' }, m.xs[i].axis));
      });
    }
    var rects = [];
    if (bars) {
      var bw = Math.max(0.8, Math.min(26, (iw / n) * 0.62));
      m.series[0].vals.forEach(function (v, i) {
        if (v === null || v <= 0) return;
        var y = Y(v);
        rects[i] = svg('rect', { x: r1(X(i) - bw / 2), width: r1(bw), y: r1(y), height: r1(Math.max(1, T + ih - y)), rx: bw > 5 ? 2 : 0, class: 'bar-v' + (m.xs[i].partial ? ' is-today' : m.xs[i].est ? ' is-est' : '') });
        g.append(rects[i]);
      });
      m.series.slice(1).forEach(function (s) {
        s.vals.forEach(function (v, i) {
          if (v > 0) g.append(svg('rect', { x: r1(X(i) - bw / 2), width: r1(bw), y: r1(Y(v)), height: r1(Math.max(1, T + ih - Y(v))), rx: bw > 5 ? 2 : 0, class: 'bar-app' + (m.xs[i].partial ? ' is-today' : '') }));
        });
      });
    } else {
      m.series.forEach(function (s, si) {
        var runs = [], run = null, second = s.app ? ' is-app' : si ? ' is-2' : '';
        s.vals.forEach(function (v, i) {
          if (v === null) { run = null; return; }
          if (!run || (m.brk && m.brk(i))) runs.push((run = []));
          run.push([r1(X(i)), r1(Y(v))]);
        });
        runs.forEach(function (p) {
          var d = 'M' + p.map(function (q) { return q[0] + ' ' + q[1]; }).join('L');
          if (p.length === 1) { g.append(svg('circle', { cx: p[0][0], cy: p[0][1], r: 2, class: 'dot-v' + second })); return; }
          if (!si) g.append(svg('path', { d: d + 'L' + p[p.length - 1][0] + ' ' + r1(T + ih) + 'L' + p[0][0] + ' ' + r1(T + ih) + 'Z', class: 'area' }));
          g.append(svg('path', { d: d, class: 'line' + second, fill: 'none' }));
        });
      });
    }
    var mark = bare || bars ? null : svg('line', { y1: T, y2: T + ih, x1: 0, x2: 0, class: 'mark', visibility: 'hidden' });
    if (mark) g.append(mark);
    return {
      svg: g, n: n, x: X,
      mark: function (i) {
        rects.forEach(function (b, k) { b.classList.toggle('is-hot', k === i); });
        if (!mark) return;
        mark.setAttribute('visibility', i < 0 ? 'hidden' : 'visible');
        if (i >= 0) { mark.setAttribute('x1', r1(X(i))); mark.setAttribute('x2', r1(X(i))); }
      },
    };
  }
  /** A figure in words: '10 Dec: 46', 'about 40 (estimate)', 'no figure'. */
  function sayAt(m, i) {
    var x = m.xs[i];
    if (m.say) return x.label + ': ' + m.say(i);
    var v = m.series[0].vals[i], a = m.series[1] && m.series[1].app ? m.series[1].vals[i] : null;
    return x.label + ': ' + (v === null ? 'no figure' : x.est ? 'about ' + m.f(v) + ' (estimate)' : m.f(v)) + (a === null ? '' : ', ' + m.f(a) + ' in the app');
  }

  var plots = [];
  /**
   * A graph that fills its place, height by o.h(); read is the element that
   * says the figure under the pointer or the arrow keys, rest what it says else.
   */
  function graph(m, o) {
    var box = el('div', { class: 'plot', tabindex: 0, role: 'group', 'data-k': o.key || null, 'aria-label': m.title + '. The arrow keys read the values.' });
    var p = null, cur = -1;
    function show(i) {
      cur = i;
      p.mark(i);
      o.read.textContent = i < 0 ? o.rest : sayAt(m, i);
    }
    o.read.textContent = o.rest;
    function near(e) {
      if (!p) return;
      var r = p.svg.getBoundingClientRect(), x = e.clientX - r.left, best = 0;
      for (var i = 1; i < p.n; i++) if (Math.abs(p.x(i) - x) < Math.abs(p.x(best) - x)) best = i;
      show(best);
    }
    box.addEventListener('pointermove', near);
    box.addEventListener('pointerdown', near);
    box.addEventListener('pointerleave', function () { if (p) show(-1); });
    box.addEventListener('blur', function () { if (p) show(-1); });
    box.addEventListener('keydown', function (e) {
      var to = { ArrowLeft: cur < 0 ? p.n - 1 : cur - 1, ArrowRight: cur < 0 ? p.n - 1 : cur + 1, Home: 0, End: p.n - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      show(Math.max(0, Math.min(p.n - 1, to)));
    });
    plots.push({ box: box, w: 0, draw: function (w) { p = drawGraph(m, w, o.h(), false); cur = -1; box.replaceChildren(p.svg); } });
    return box;
  }
  function drawPlots(again) {
    plots = plots.filter(function (p) { return p.box.isConnected; });
    plots.forEach(function (p) {
      var w = Math.floor(p.box.clientWidth) || 600;
      if (p.w === w && !again) return;
      p.w = w;
      p.draw(w);
    });
  }
  function spark(m, w) { return drawGraph(m, w || 128, 26, true).svg; }

  /** A table of every figure, the newest first; heads and rows of texts. */
  function tableBox(heads, rows, label) {
    var t = el('table', null, el('thead', null, el('tr', null, heads.map(function (h) { return el('th', { scope: 'col' }, h); }))), el('tbody', null, rows.map(function (r) {
      return el('tr', null, r.map(function (c) { return el('td', null, c); }));
    })));
    return el('div', { class: 'tbox', tabindex: 0, role: 'group', 'aria-label': label }, t);
  }
`;
