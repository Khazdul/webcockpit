return (async () => {
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  const afterFrame = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(performance.now()); c.port2.postMessage(0); });
  const sc = document.querySelector('.wc-scroller'), rowsEl = document.querySelector('.wc-rows');
  const real = [...rowsEl.querySelectorAll('.wc-row')].slice(-12);
  const out = { rows: rowsEl.querySelectorAll('.wc-row').length, tests: {} };
  const S = (c, o) => Object.assign(c.style, o);
  const mk = (style, n) => { const c = document.createElement('div'); c.className = 'wc-chunk'; if (style) S(c, style); for (let i = 0; i < n; i += 12) c.append(...real.map((x) => x.cloneNode(true))); if (n) c.style.setProperty('contain-intrinsic-block-size', 'auto calc(var(--cell-h) * ' + c.children.length + ')'); return c; };
  const NONE = { contentVisibility: 'visible', contain: 'none' }, VIS = { contentVisibility: 'visible' };
  async function series(name, pre, tailStyle) {
    const made = pre.map(([style, n]) => mk(style, n));
    rowsEl.append(...made);
    const chunk = mk(tailStyle, 0); rowsEl.append(chunk); made.push(chunk);
    sc.scrollTop = sc.scrollHeight;
    await raf(); await raf(); await raf(); await raf();
    const res = [];
    for (let n = 0; n < 264; n += 12) {
      await raf(); await raf();
      await new Promise((done) => requestAnimationFrame(async () => {
        const built = real.map((x) => x.cloneNode(true));
        const t0 = performance.now();
        chunk.append(...built);
        chunk.style.setProperty('contain-intrinsic-block-size', 'auto calc(var(--cell-h) * ' + chunk.children.length + ')');
        sc.scrollTop = sc.scrollHeight;
        const t1 = performance.now();
        const t2 = await afterFrame();
        res.push([+(t1 - t0).toFixed(2), +(t2 - t1).toFixed(2)]);
        done();
      }));
    }
    await raf(); await raf();
    for (const c of made) c.remove();
    sc.scrollTop = sc.scrollHeight;
    await raf(); await raf(); await raf();
    const med = (r, i) => { const v = r.map((x) => x[i]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
    out.tests[name] = { layoutEarly: med(res.slice(2, 8), 0), layoutLate: med(res.slice(14), 0), rest: med(res.slice(2), 1) };
  }
  for (const round of [1, 2]) {
    const r = ' r' + round;
    await series('tail contained, nothing before' + r, [], null);
    await series('tail contained, 204 rendered contained rows before' + r, [[VIS, 204]], null);
    await series('tail contained, 408 before' + r, [[VIS, 204], [VIS, 204]], null);
    await series('tail contained, 816 before' + r, [[VIS, 204], [VIS, 204], [VIS, 204], [VIS, 204]], null);
    await series('tail contained, 816 before in c-v auto chunks (page-like)' + r, [[null, 204], [null, 204], [null, 204], [null, 204]], null);
    await series('tail UNcontained, 816 before in c-v auto chunks' + r, [[null, 204], [null, 204], [null, 204], [null, 204]], NONE);
    await series('tail UNcontained, 816 rendered contained before' + r, [[VIS, 204], [VIS, 204], [VIS, 204], [VIS, 204]], NONE);
    await series('all uncontained, 816 before' + r, [[NONE, 204], [NONE, 204], [NONE, 204], [NONE, 204]], NONE);
    await series('tail contained, 816 before in c-v auto chunks of 48' + r, Array.from({ length: 17 }, () => [null, 48]), null);
  }
  return JSON.stringify(out);
})();
