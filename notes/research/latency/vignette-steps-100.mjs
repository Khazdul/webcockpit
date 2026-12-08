// Stage 100 M56 (vignette-steps-100.md): the body module's resting/sleeping vignette (src/weather/worker/body.ts)
// rendered on a fixed clock at 12 Hz and 3 Hz for two breathing periods (11 s), in a headless browser's 2d canvas;
// per pair of consecutive frames the largest change of the front layer's alpha and of the composited pixel over
// white (255), a light text grey (204) and a dark background (26), all in 8-bit levels.
//   node notes/research/latency/vignette-steps-100.mjs [chromium|firefox]
import { chromium, firefox } from 'playwright';
import { build } from 'esbuild';
import path from 'node:path';
const src = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../src/weather');
const bundled = await build({
  stdin: { contents: `import { bodyModule } from '${src}/worker/body'; import { themeInfo } from '${src}/palette'; globalThis.VIG = { bodyModule, themeInfo };`, resolveDir: src, loader: 'ts' },
  bundle: true, format: 'iife', write: false, logLevel: 'error',
});
const code = bundled.outputFiles[0].text;
const which = process.argv[2] === 'firefox' ? firefox : chromium;
const b = await which.launch({ headless: true });
const p = await b.newPage();
await p.setContent('<html><body></body></html>');
await p.addScriptTag({ content: code });
const res = await p.evaluate(async () => {
  const W = 864, H = 486; // CSS px of a 1728x972 window at dpr 1 / 2 (half: the vignette is a stretched 192x120 picture, so the steps are the same)
  const out = {};
  for (const pos of ['resting', 'sleeping']) for (const hz of [12, 3]) {
    const cv = new OffscreenCanvas(W, H), fr = cv.getContext('2d', { willReadFrequently: true });
    const mix = { resting: pos === 'resting' ? 1 : 0, sleeping: pos === 'sleeping' ? 1 : 0, down: 0 };
    const env = { W, H, dpr: 1, front: fr, back: fr, cats: { body: true }, settled: { position: pos }, mix, protect: { solidTop: H, fadeTop: H, left: 0 }, textPanes: [], speed: 1, theme: VIG.themeInfo('#14161a'), cpu: false };
    const m = VIG.bodyModule();
    m.init(env); m.resize(env);
    const dt = 1 / hz;
    let prev = null, maxA = 0, maxW = 0, maxG = 0, maxBg = 0, changedPx = 0, frames = 0, framesChanged = 0, aMax = 0;
    const steps = Math.round(5.5 * 2 * hz);
    for (let i = 0; i < steps; i++) {
      fr.setTransform(1, 0, 0, 1, 0, 0); fr.globalAlpha = 1; fr.clearRect(0, 0, W, H);
      fr.save(); m.frame(env, i === 0 ? dt : dt, 0); fr.restore();
      const d = fr.getImageData(0, 0, W, H).data;
      const a = new Uint8Array(W * H); for (let k = 0; k < W * H; k++) { a[k] = d[k * 4 + 3]; if (a[k] > aMax) aMax = a[k]; }
      if (prev && i > 1) {
        frames++;
        let ch = 0;
        for (let k = 0; k < a.length; k++) {
          const da = Math.abs(a[k] - prev[k]); if (!da) continue; ch++;
          if (da > maxA) maxA = da;
          const comp = (C, x) => Math.round(C * (1 - x / 255));
          maxW = Math.max(maxW, Math.abs(comp(255, a[k]) - comp(255, prev[k])));
          maxG = Math.max(maxG, Math.abs(comp(204, a[k]) - comp(204, prev[k])));
          maxBg = Math.max(maxBg, Math.abs(comp(26, a[k]) - comp(26, prev[k])));
        }
        changedPx = Math.max(changedPx, ch / a.length);
        if (ch) framesChanged++;
      }
      prev = a;
    }
    out[pos + '@' + hz] = { frames, framesChanged, frontAlphaMax: aMax, maxAlphaStep: maxA, overWhite: maxW, overGrey204: maxG, overBg26: maxBg, maxShareChanged: +changedPx.toFixed(3) };
  }
  return out;
});
console.log(which.name(), JSON.stringify(res, null, 1));
await b.close();
