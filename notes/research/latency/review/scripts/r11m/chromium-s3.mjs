// r11: Chromium's S3 in the pulse and group states, per run: the frames between the output-DOM mark and the first
// commit over the output pane (in 16.7 ms frames), and how many commits came between (the animation's own frames).
//   node chromium-s3.mjs
import fs from 'node:fs';
const ROOT = process.env.HOME + '/.cache/webcockpit-latency/s98/';
const runs = ['m43-m-r1', 'm43-m-r2', 'm43-m-r3', 'm43-m-r4', 'm43-f-r1', 'm43-f-r2', 'm43-f-r3', 'm43-f-r4'];
for (const st of ['still', 'pulse', 'group']) for (const b of runs) {
  const r = b.slice(-1);
  const f = `${ROOT}${b}/${b}_r${r}_chromium_${st}.json`;
  if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  const P = d.marks.pane, dpr = P[4];
  const outs = d.marks.domOut.map((x) => x - d.midnight).sort((a, b) => a - b);
  const cm = d.all.filter((c) => String(c[1]) === String(d.main));
  const rect = (s) => { const v = s.replace('s:', '').split(',').map(Number); return s.startsWith('s:') ? v.map((x) => x * dpr) : v; };
  const pane = (c) => c[2].map(rect).some(([x, y, w, h]) => Math.min(x + w, (P[0] + P[2]) * dpr) - Math.max(x, P[0] * dpr) >= 40 && Math.min(y + h, (P[1] + P[3]) * dpr) - Math.max(y, P[1] * dpr) >= 30);
  const hist = {}, between = [];
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i]; const o = outs.find((x) => x >= t - 0.5 && x < t + 300); if (o === undefined) continue;
    const after = cm.filter((c) => c[0] >= o + 3.6 && c[0] < o + 200);
    const k = after.findIndex(pane); if (k < 0) continue;
    hist[k] = (hist[k] ?? 0) + 1; between.push(k);
  }
  console.log(`${st} ${b}: commits before the text's commit (after mark+3.6): ${JSON.stringify(hist)}`);
}
