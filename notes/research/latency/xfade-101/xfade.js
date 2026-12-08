// Stage 101 goal 1 round 4 (r30 F2): the deck's cross-fade (sky.ts drawDeck) replayed on its own, in a worker's
// OffscreenCanvas and on the page, read back with getImageData. A classic script: importScripts() in the worker,
// <script> on the page. self.XF.all(cfg) runs every arm in that context and resolves to a list of results.
//
// Per step: dC <- copy at 1-k of dP, then lighter at k of dN (op 'copy', main), or clearRect then source-over at 1-k,
// then lighter at k (op 'clear', the r30 F8 fix); dC keeps the previous step's result (as the deck's dC does); at the
// end of a key (F steps) dP/dN swap and the new dN gets a putImageData (as the deck). Regions of 1/9 of the width:
// dP and dN identical (semi-transparent, opaque, faint, noise) and different. 'dirty': dC filled with opaque
// magenta before each step (a correct copy erases it). read 'every': getImageData of dC after every step; 'once': a
// fresh set of canvases per target step, read back only once, at that step (no earlier read-back can have moved it
// off the GPU).
(function () {
  const REG = [
    ['same-semi', [180, 190, 200, 128], [180, 190, 200, 128]],
    ['same-opaque', [180, 190, 200, 255], [180, 190, 200, 255]],
    ['same-faint', [200, 205, 215, 40], [200, 205, 215, 40]],
    ['same-noise', null, null],
    ['diff-semi', [180, 190, 200, 100], [220, 225, 230, 180]],
    ['clear-to-semi', [0, 0, 0, 0], [200, 200, 210, 150]],
    ['semi-to-clear', [200, 200, 210, 150], [0, 0, 0, 0]],
    ['diff-opaque', [100, 110, 120, 255], [200, 210, 220, 255]],
    ['opaque-to-clear', [60, 70, 80, 255], [0, 0, 0, 0]],
  ];
  const NR = REG.length;
  // deterministic noise: cloud-like alpha 0..200, colour 150..250
  const noise = (i) => {
    let x = (i * 2654435761) >>> 0;
    x ^= x >>> 13; x = Math.imul(x, 1274126177) >>> 0; x ^= x >>> 16;
    return x;
  };
  function pattern(w, h, which) {
    const im = new ImageData(w, h), d = im.data, rw = w / NR;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const r = Math.min(NR - 1, Math.floor(x / rw)), j = (y * w + x) * 4;
        let c = REG[r][which === 'P' ? 1 : 2];
        if (!c) {
          const n = noise(y * w + x);
          c = [150 + (n & 63) + 30, 150 + ((n >>> 6) & 63) + 30, 160 + ((n >>> 12) & 63) + 20, (n >>> 18) % 201];
        }
        d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = c[3];
      }
    return im;
  }
  // region means of an RGBA buffer (unpremultiplied as getImageData gives it), and alpha-weighted (premultiplied)
  // colour means, the quantity the cross-fade is linear in
  function means(d, w, h) {
    const rw = w / NR, out = [];
    for (let r = 0; r < NR; r++) {
      const x0 = Math.ceil(r * rw) + 1, x1 = Math.floor((r + 1) * rw) - 1;
      let R = 0, G = 0, B = 0, A = 0, n = 0;
      for (let y = 0; y < h; y++)
        for (let x = x0; x < x1; x++) {
          const j = (y * w + x) * 4, a = d[j + 3] / 255;
          R += d[j] * a; G += d[j + 1] * a; B += d[j + 2] * a; A += d[j + 3]; n++;
        }
      out.push([R / n, G / n, B / n, A / n].map((v) => Math.round(v * 100) / 100));
    }
    return out;
  }
  // what the spec gives (float, premultiplied): P(1-k) + N k, clamped
  function expect(P, N, k, w, h) {
    const d = new Float32Array(w * h * 4);
    for (let i = 0; i < w * h * 4; i += 4) {
      const ap = P[i + 3] / 255, an = N[i + 3] / 255;
      const a = Math.min(1, ap * (1 - k) + an * k);
      for (let c = 0; c < 3; c++) {
        const pm = Math.min(1, (P[i + c] / 255) * ap * (1 - k) + (N[i + c] / 255) * an * k);
        d[i + c] = a > 0 ? (pm / a) * 255 : 0;
      }
      d[i + 3] = a * 255;
    }
    return means(d, w, h);
  }
  const mk = (kind, w, h) => {
    if (kind === 'off') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  };
  const frame = () =>
    new Promise((res) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => res()) : setTimeout(res, 16)));

  // one sequence: steps 1..upto (k = s/F within a key, swap at s = F), reading back at every step or only at upto
  async function seq({ kind, op, read, dirty, w, h, F, upto, disp }) {
    const dP = mk(kind, w, h), dN = mk(kind, w, h), dC = mk(kind, w, h);
    const gP = dP.getContext('2d'), gN = dN.getContext('2d'), C = dC.getContext('2d');
    let pP = pattern(w, h, 'P'), pN = pattern(w, h, 'N');
    // as deckNow: dN by putImageData, dP a copy of it (here: P's own pattern by putImageData)
    gP.putImageData(pP, 0, 0);
    gN.putImageData(pN, 0, 0);
    let cP = dP, cN = dN, cgN = gN, cgP = gP, ph = 0;
    const rows = [];
    for (let s = 1; s <= upto; s++) {
      ph = s % F;
      if (s % F === 0) {
        // swap, the new dN gets a putImageData (the deck's next key; here: the pattern dP had, so it cycles)
        [cP, cN] = [cN, cP];
        [cgP, cgN] = [cgN, cgP];
        [pP, pN] = [pN, pP];
        cgN.putImageData(pN, 0, 0);
      }
      const k = ph / F;
      if (dirty) {
        C.globalCompositeOperation = 'source-over';
        C.globalAlpha = 1;
        C.fillStyle = 'rgb(255,0,255)';
        C.fillRect(0, 0, w, h);
      }
      if (op === 'copy') {
        C.globalCompositeOperation = 'copy';
        C.globalAlpha = 1 - k;
        C.drawImage(cP, 0, 0);
      } else {
        C.globalCompositeOperation = 'source-over';
        C.globalAlpha = 1;
        C.clearRect(0, 0, w, h);
        C.globalAlpha = 1 - k;
        C.drawImage(cP, 0, 0);
      }
      C.globalCompositeOperation = 'lighter';
      C.globalAlpha = k;
      C.drawImage(cN, 0, 0);
      C.globalCompositeOperation = 'source-over';
      C.globalAlpha = 1;
      // shown, as the deck is drawn onto the back canvas each frame
      if (disp) {
        disp.globalAlpha = 0.62;
        disp.clearRect(0, 0, disp.canvas.width, disp.canvas.height);
        disp.drawImage(dC, 0, 0, w, h, 0, 0, disp.canvas.width, disp.canvas.height);
        disp.globalAlpha = 1;
      }
      if (read === 'every' || s === upto) {
        const got = means(C.getImageData(0, 0, w, h).data, w, h);
        const exp = expect(pP.data, pN.data, k, w, h);
        rows.push({ s, k: Math.round(k * 1000) / 1000, got, exp });
      }
      await frame();
    }
    return rows;
  }

  async function all({ where, kinds, disp, F = 12, sizes = [[360, 73], [1440, 292]] }) {
    const out = [];
    for (const [w, h] of sizes)
      for (const kind of kinds)
        for (const op of ['copy', 'clear'])
          for (const dirty of [false, true]) {
            const base = { where, kind, op, dirty, w, h, F };
            out.push({ ...base, read: 'every', rows: await seq({ ...base, read: 'every', upto: 2 * F + 2, disp }) });
            const rows = [];
            for (const upto of [1, 3, 6, 9, 11, 12, 13, 18, 23]) rows.push(...(await seq({ ...base, read: 'once', upto, disp })));
            out.push({ ...base, read: 'once', rows });
          }
    return { regions: REG.map((r) => r[0]), out };
  }
  self.XF = { all, REG };
})();
