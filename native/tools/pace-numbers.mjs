// pace.sh's logs: ms from each write to the first picture after it, and to the first with game text (`--marks`).
import fs from 'node:fs';
const [sentLog, waylandLog] = process.argv.slice(2);
const sent = fs.readFileSync(sentLog, 'utf8').split('\n').filter((l) => l.startsWith('sent')).map((l) => l.split(' ')).map(([, t, kind]) => ({ t: +t, kind })).slice(5);
const commits = [];
let surface = null, text = false, armed = false;
for (const l of fs.readFileSync(waylandLog, 'latin1').split('\n')) {
  if (/^mark /.test(l)) [text, armed] = [l === 'mark text', true];
  const m = /^\[(\d+):(\d+):(\d+\.\d+)\].*-> (wl_surface#\d+)\.commit/.exec(l);
  if (!m || !armed) continue;
  surface ??= m[4];
  if (m[4] !== surface) continue;
  commits.push({ t: ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000, text });
  armed = false;
}
const q = (a, p) => a.sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]?.toFixed(2);
for (const kind of ['all', 'room', 'fight']) {
  const s = sent.filter((x) => kind === 'all' || x.kind === kind);
  const d = (ok) => s.map((x) => commits.find((c) => c.t > x.t && ok(c))?.t - x.t).filter((x) => x < 100);
  const [any, own] = [d(() => true), d((c) => c.text)];
  console.log(`${kind.padEnd(5)} n ${String(own.length).padStart(3)}  text: median ${q(own, 0.5)} p90 ${q(own, 0.9)} max ${q(own, 1)}   first picture: median ${q(any, 0.5)} p90 ${q(any, 0.9)}`);
}
console.log(`pictures ${commits.length}, with text ${commits.filter((c) => c.text).length}, writes ${sent.length}`);
