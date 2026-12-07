// r10: a Cockpit (or tt++) kitty run: surfaces, commits before the first send, gaps between sends, commits by time after a send.
import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const surf = {}; for (const c of d.all) surf[c[1]] = (surf[c[1]] || 0) + 1;
const main = d.all.filter((c) => c[1] === d.main).map((c) => c[0]);
const s = d.sends;
console.log('surfaces', surf, 'main', d.main, 'sends', s.length, 'first commit', (main[0] - s[0]).toFixed(0), 'ms vs send0; end', (d.end - s.at(-1)).toFixed(0));
const pre = main.filter((t) => t < s[0]); console.log('pre-send commits', pre.length, 'over', pre.length ? ((s[0] - pre[0]) / 1000).toFixed(1) : 0, 's; last 20 gaps', pre.slice(-21).map((t, i, a) => i ? (t - a[i - 1]).toFixed(0) : null).slice(1).join(' '));
const gaps = s.slice(1).map((t, i) => t - s[i]).sort((a, b) => a - b); console.log('send gaps min/med/max', gaps[0].toFixed(0), gaps[gaps.length >> 1].toFixed(0), gaps.at(-1).toFixed(0));
const bins = new Array(30).fill(0);
for (let i = 1; i < s.length - 1; i++) for (const t of main) { const x = t - s[i]; if (x > 0 && x < s[i + 1] - s[i] && x < 600) bins[Math.floor(x / 20)]++; }
console.log('commits per 20 ms bin after a send:', bins.join(' '));
for (let i = 5; i < 8; i++) console.log('send', i, main.filter((t) => t > s[i] - 50 && t < s[i + 1]).map((t) => (t - s[i]).toFixed(1)).join(' '));
