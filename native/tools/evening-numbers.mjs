// evening.sh's trace as a table, ten rows over the session: evening-numbers.mjs <trace.jsonl>
import fs from 'node:fs';
const rows = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.s !== undefined); // (Not those of one long thing.)
const out = fs.readFileSync(`${process.argv[2]}.outside`, 'utf8').trim().split('\n').map((l) => l.split(' ').map(Number));
const mb = (n) => (n / 1048576).toFixed(0).padStart(6);
const parts = Math.min(10, rows.length);
const cut = (a, i) => a.slice(Math.floor((i * a.length) / parts), Math.max(Math.floor((i * a.length) / parts) + 1, Math.floor(((i + 1) * a.length) / parts)));
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
console.log('µs: mean of the 5 s medians / p90s / the longest; MiB at the end of each part');
console.log('   s |      net (text in core) |          draw |          tick |           map |         store |  core outsd | map outsd |  rss   gpu  data threads');
for (let i = 0; i < parts; i++) {
  const r = cut(rows, i), o = cut(out, i).filter((x) => x[0] > 0).at(-1) ?? [0, 0, 0, 0];
  const t = (k) => {
    const v = r.map((x) => x[k]).filter(Boolean);
    return v.length ? `${mean(v.map((x) => x.med)).toFixed(0)}/${mean(v.map((x) => x.p90)).toFixed(0)}/${Math.max(...v.map((x) => x.max))}` : '-';
  };
  const e = r.at(-1);
  console.log(`${String(e.s).padStart(4)} | ${t('net').padStart(23)} | ${['draw', 'tick', 'map', 'store'].map((k) => t(k).padStart(13)).join(' | ')} | ${mb(e.coreHeap ?? 0)}${mb(e.coreOutside ?? 0)} | ${mb(e.mapHeap ?? 0)}${mb(e.mapOutside ?? 0)} | ${mb(o[0] * 1024)}${mb(o[1] * 1024)}${mb(o[2])} ${o[3]}`);
}
