// The switch check: frames (PPM, epoch-ms names) and the dump's switch log. For each captured frame the mean absolute
// difference to the previous and the next; a frame is an outlier (a blank or a stale picture shown once) when it differs
// from both neighbours by more than K times what the neighbours differ from each other. Reports outliers near switches
// (±250 ms) and elsewhere, and the capture's rate.
import fs from 'node:fs';
import path from 'node:path';
const [dir, dumpDir] = process.argv.slice(2);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.ppm')).sort();
const read = (f) => {
  const b = fs.readFileSync(path.join(dir, f));
  let i = 0, fields = [];
  while (fields.length < 4) {
    while (b[i] === 0x20 || b[i] === 0x0a) i++;
    let s = '';
    while (b[i] !== 0x20 && b[i] !== 0x0a) s += String.fromCharCode(b[i++]);
    fields.push(s);
  }
  return { w: +fields[1], h: +fields[2], px: b.subarray(i + 1) };
};
const diff = (a, b) => {
  let s = 0;
  const n = Math.min(a.px.length, b.px.length);
  for (let i = 0; i < n; i += 3) s += Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]);
  return s / (n / 3);
};
const mean = (a) => { let s = 0; for (let i = 0; i < a.px.length; i++) s += a.px[i]; return s / a.px.length; };
const t = files.map((f) => +f.slice(0, -4));
let sw = [];
for (const f of fs.readdirSync(dumpDir)) {
  if (!f.endsWith('.json')) continue;
  const j = JSON.parse(fs.readFileSync(path.join(dumpDir, f)));
  sw = sw.concat(j.verifyEnd?.trial?.wx?.switchAt ?? []);
}
console.log(`frames ${files.length}, ${((files.length - 1) / ((t.at(-1) - t[0]) / 1000)).toFixed(1)} a second; switches logged ${sw.length}`);
let prev = read(files[0]), cur = read(files[1]);
const out = [];
const means = [mean(prev)];
for (let k = 1; k < files.length - 1; k++) {
  const next = read(files[k + 1]);
  const a = diff(prev, cur), b = diff(cur, next), c = diff(prev, next);
  means.push(mean(cur));
  const near = sw.find(([ts]) => Math.abs(ts - t[k]) < 250);
  if (Math.min(a, b) > 3 * Math.max(c, 0.5)) out.push({ k, t: t[k], a: a.toFixed(2), b: b.toFixed(2), c: c.toFixed(2), mean: mean(cur).toFixed(1), near: near ? `${near[1]} ${t[k] - near[0]} ms` : '' });
  prev = cur; cur = next;
}
const nearSw = (ts) => sw.some(([s]) => Math.abs(s - ts) < 250);
console.log(`outliers ${out.length}, near a switch ${out.filter((o) => o.near).length}`);
for (const o of out.slice(0, 40)) console.log(JSON.stringify(o));
// frames captured within 250 ms after each switch
let cov = 0;
for (const [s] of sw) if (t.some((x) => x >= s && x < s + 250)) cov++;
console.log(`switches with a frame captured in the 250 ms after: ${cov} of ${sw.length}`);
