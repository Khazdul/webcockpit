import fs from 'node:fs';
const [f, dumpf] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(dumpf, 'utf8'));
// stream-parse: one event per line
const txt = fs.readFileSync(f, 'utf8');
const clock = JSON.parse('{' + txt.slice(txt.lastIndexOf('"wcClock"')).replace(/\}\s*$/, '') + '}').wcClock;
const toWall = (ts) => clock.start.wallMs + (ts - clock.start.monoUs) / 1000;
const L = [];
for (const line of txt.split('\n')) { if (!line.includes('"name":"Layout"') ) continue; const e = JSON.parse(line.replace(/,$/, "")); if (e.ph === 'X' && toWall(e.ts) < d.end) L.push(e); }
L.sort((a, b) => a.ts - b.ts);
console.log(L.filter((e) => e.args.beginData.dirtyObjects >= 20).map((e) => (e.dur / 1000).toFixed(1) + '/' + e.args.beginData.totalObjects).join(' '));
