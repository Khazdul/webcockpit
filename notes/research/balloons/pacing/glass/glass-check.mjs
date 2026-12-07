// M38 (stage 98: n/a under frame_rate 0, which asks for no frame callbacks): the recorder checked against the client's own Wayland log (the bench's WAYLAND_DEBUG). Within the recorder's
// window: the client's commits a second, the distinct compositor times its frame callbacks were answered with (each
// is a frame the compositor rendered with the client's surface, at most one a refresh), and the refreshes the
// recorder saw rendered. Fewer by the recorder than by the callbacks: the recorder missed frames.
//   node glass-check.mjs <run.glass.txt ...>
import fs from 'node:fs';
import zlib from 'node:zlib';

for (const g of process.argv.slice(2)) {
  const b = g.replace(/\.glass\.txt$/, '');
  const rows = fs.readFileSync(g, 'utf8').split('\n').filter((l) => /^\d/.test(l)).map((l) => l.split(' ').map(Number));
  if (rows.length < 10 || !fs.existsSync(`${b}.wayland.log.gz`)) { console.log(`${b}: no data`); continue; }
  const P = 1000 / 60.001, t0 = rows[0][0] / 1e6;
  const ks = new Set(rows.map((r) => Math.round((r[0] / 1e6 - t0) / P)));
  const span = (rows.at(-1)[0] - rows[0][0]) / 1e9;
  // the recorder's window on the wall clock: the idle (or sends) mark + its delay is not exact, so take the
  // recorder's own end: the file's mtime, and its span before it
  const end = fs.statSync(g).mtimeMs / 1000, start = end - span;
  const log = zlib.gunzipSync(fs.readFileSync(`${b}.wayland.log.gz`)).toString();
  const day = Math.floor(start / 86400) * 86400;
  const done = new Set();
  const commits = new Map();
  for (const line of log.split('\n')) {
    const m = line.match(/^\[(\d+):(\d+):([\d.]+)\]/);
    if (!m) continue;
    let t = day + Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    if (t < start || t > end) continue;
    const d = line.match(/wl_callback#\d+\.done\((\d+)\)/);
    if (d) done.add(d[1]);
    const c = line.match(/-> wl_surface#(\d+)\.commit/);
    if (c) commits.set(c[1], (commits.get(c[1]) ?? 0) + 1);
  }
  const top = [...commits.entries()].sort((a, c) => c[1] - a[1])[0];
  console.log(`${b.split('/').pop()}: ${span.toFixed(1)} s; client commits/s ${top ? (top[1] / span).toFixed(1) : '–'} (surface #${top?.[0]}), frames answered/s ${done.size / span < 1 ? 'n/a (no frame callbacks: frame_rate 0 paints without them; 60/s on the glass is every refresh)' : (done.size / span).toFixed(1)}, recorder refreshes/s ${(ks.size / span).toFixed(1)}`);
}
