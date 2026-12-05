return (async () => {
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  const afterFrame = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(performance.now()); c.port2.postMessage(0); });
  const sc = document.querySelector('.wc-scroller'), rowsEl = document.querySelector('.wc-rows');
  const real = [...rowsEl.querySelectorAll('.wc-row')].slice(-12);
  const out = { chunks: rowsEl.querySelectorAll('.wc-chunk').length, rows: rowsEl.querySelectorAll('.wc-row').length, lastChunkRows: rowsEl.lastElementChild.children.length, viewportRows: Math.round(sc.clientHeight / real[0].getBoundingClientRect().height), tests: {} };
  async function series(name, chunkRows, total, prep, opt = {}) {
    const res = [], made = [];
    let chunk = null;
    for (let n = 0; n < total; n += 12) {
      await raf(); await raf();
      await new Promise((done) => requestAnimationFrame(async () => {
        if (!chunk || chunk.children.length >= chunkRows) { chunk = document.createElement('div'); chunk.className = opt.cls ?? 'wc-chunk'; if (prep) prep(chunk); rowsEl.append(chunk); made.push(chunk); }
        const built = real.map((x) => x.cloneNode(true));
        const t0 = performance.now();
        chunk.append(...built);
        if (!opt.noCis) chunk.style.setProperty('contain-intrinsic-block-size', 'auto calc(var(--cell-h) * ' + chunk.children.length + ')');
        const h = sc.scrollHeight;
        const t1 = performance.now();
        sc.scrollTop = h;
        const t2 = performance.now();
        const t3 = await afterFrame();
        res.push([+(t1 - t0).toFixed(2), +(t2 - t1).toFixed(2), +(t3 - t2).toFixed(2)]);
        done();
      }));
    }
    await raf(); await raf();
    for (const c of made) c.remove();
    sc.scrollTop = sc.scrollHeight;
    await raf(); await raf(); await raf();
    const r = res.slice(4), med = (i) => { const v = r.map((x) => x[i]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
    out.tests[name] = { layout: med(0), scroll: med(1), rest: med(2), n: r.length };
  }
  const S = (c, o) => Object.assign(c.style, o);
  for (const round of [1, 2]) {
    await series('base (contain content, c-v auto) r' + round, 200, 480);
    await series('base, no contain-intrinsic write r' + round, 200, 480, null, { noCis: true });
    await series('contain none, c-v visible r' + round, 200, 480, (c) => S(c, { contentVisibility: 'visible', contain: 'none' }));
    await series('contain none, c-v visible, no c-i write r' + round, 200, 480, (c) => S(c, { contentVisibility: 'visible', contain: 'none' }), { noCis: true });
    await series('contain content, c-v visible r' + round, 200, 480, (c) => S(c, { contentVisibility: 'visible' }));
    await series('contain layout style, c-v visible r' + round, 200, 480, (c) => S(c, { contentVisibility: 'visible', contain: 'layout style' }));
    await series('contain paint, c-v visible r' + round, 200, 480, (c) => S(c, { contentVisibility: 'visible', contain: 'paint' }));
    await series('contain layout, c-v visible r' + round, 200, 480, (c) => S(c, { contentVisibility: 'visible', contain: 'layout' }));
    await series('contain none, c-v auto r' + round, 200, 480, (c) => S(c, { contain: 'none' }));
    await series('base, chunks of 48 r' + round, 48, 480);
    await series('plain div (no class) r' + round, 200, 480, null, { cls: 'x-plain', noCis: true });
  }
  return JSON.stringify(out);
})();
