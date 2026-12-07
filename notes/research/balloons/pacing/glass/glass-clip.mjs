// Stage 99 (M49): the owner's clips from the fixed-box recorder's frames (glass-cap `rec ... <frames>`: raw RGB24 of
// the box in logical px, one frame per compositor render, timestamps in <frames>.idx). Every frame is put on the
// screen's 60 Hz grid by its timestamp; a refresh the compositor did not render showed the picture before, so the
// clip repeats it: the clip shows what the glass showed, refresh by refresh.
//   node glass-clip.mjs <frames> [--out=<base>] [--crop=X,Y,W,H] [--strip=FROM,N]
// Writes <base>.mp4 (real time, 60 fps), <base>-quarter.mp4 (a quarter of the speed: each refresh 4 frames of 60),
// <base>-strip.png (N refreshes side by side from refresh FROM, default 60,8: a still sequence) and removes nothing.
// --crop (logical px inside the box) cuts every frame the same way (a fixed crop, never one that follows a balloon).
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const file = args.find((a) => !a.startsWith('--'));
if (!file) { console.error('usage: node glass-clip.mjs <frames> [--out=base] [--crop=X,Y,W,H] [--strip=FROM,N]'); process.exit(2); }
const idx = fs.readFileSync(`${file}.idx`, 'utf8').trim().split('\n');
const [w, h] = idx.shift().replace('#', '').trim().split(/\s+/).map(Number);
const ts = idx.map(Number);
const size = w * h * 3;
const raw = fs.readFileSync(file);
const n = Math.min(ts.length, Math.floor(raw.length / size));
if (n < 2) { console.error('glass-clip: fewer than 2 frames'); process.exit(1); }
const P = 1000 / 60.001;
const t0 = ts[0] / 1e6;
const kOf = (t) => Math.round((t / 1e6 - t0) / P);
// the frame shown at each refresh: the last one rendered at or before it
const K = kOf(ts[n - 1]);
const at = new Array(K + 1).fill(-1);
for (let i = 0; i < n; i++) at[kOf(ts[i])] = i;
let repeats = 0;
for (let k = 1; k <= K; k++) if (at[k] < 0) { at[k] = at[k - 1]; repeats++; }
const [cx, cy, cw, ch] = (opt('crop', `0,0,${w},${h}`)).split(',').map(Number);
const ew = cw - (cw % 2), eh = ch - (ch % 2); // even sizes for yuv420p
const frame = (i) => {
  const out = Buffer.alloc(ew * eh * 3);
  for (let y = 0; y < eh; y++) raw.copy(out, y * ew * 3, i * size + ((cy + y) * w + cx) * 3, i * size + ((cy + y) * w + cx + ew) * 3);
  return out;
};
const all = Buffer.concat(at.map(frame));
const base = opt('out', file.replace(/\.frames$/, ''));
const enc = (outFile, rate) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${ew}x${eh}`, '-r', String(rate), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', String(rate), outFile], { input: all, maxBuffer: 1 << 30 });
  if (r.status !== 0) { console.error(`ffmpeg failed for ${outFile}: ${r.stderr}`); process.exit(1); }
};
enc(`${base}.mp4`, 60);
enc(`${base}-quarter.mp4`, 15);
const [from, cnt] = opt('strip', '60,8').split(',').map(Number);
const sel = at.slice(from, from + cnt);
if (sel.length) {
  const strip = Buffer.alloc(ew * sel.length * eh * 3);
  sel.forEach((i, j) => { const f = frame(i); for (let y = 0; y < eh; y++) f.copy(strip, (y * ew * sel.length + j * ew) * 3, y * ew * 3, (y + 1) * ew * 3); });
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${ew * sel.length}x${eh}`, '-i', '-', '-frames:v', '1', `${base}-strip.png`], { input: strip, maxBuffer: 1 << 30 });
  if (r.status !== 0) console.error(`ffmpeg failed for the strip: ${r.stderr}`);
}
console.log(`${file}: ${n} frames, ${K + 1} refreshes (${repeats} not rendered, shown as repeats), ${ew}x${eh} -> ${base}.mp4, ${base}-quarter.mp4, ${base}-strip.png`);
