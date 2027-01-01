// The card's own clock beside a measuring (Linux, Intel): the same picture takes 14 ms at 1400 MHz and 19 at 1000, and the card
// chooses as it likes. Milliseconds times megahertz are the work itself.
//   node native/tools/map3d/clock.mjs write <file> <seconds> &     what it is, every 20 ms
//   node native/tools/map3d/clock.mjs read <file> <look.mjs's output>...   per shot with `bench` and `each: true`
import fs from 'node:fs';

const [, , what, file, ...rest] = process.argv;
if (what === 'write') {
  const at = fs.readdirSync('/sys/class/drm').map((c) => `/sys/class/drm/${c}/gt/gt0/rps_act_freq_mhz`).find((p) => fs.existsSync(p));
  if (!at) throw new Error('no such card');
  const out = fs.openSync(file, 'w');
  const till = Date.now() + 1000 * Number(rest[0]);
  const t = setInterval(() => {
    fs.writeSync(out, `${Date.now()} ${fs.readFileSync(at, 'utf8').trim()}\n`);
    if (Date.now() > till) clearInterval(t);
  }, 20);
} else {
  const clock = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => l.split(' ').map(Number));
  const mid = (l) => l.sort((a, b) => a - b)[l.length >> 1] ?? NaN;
  for (const log of rest) for (const l of fs.readFileSync(log, 'utf8').split('\n')) {
    const m = /^(\S+) (\{.*\})$/.exec(l);
    const each = m && JSON.parse(m[2]).each;
    if (!each) continue;
    const ms = mid(each.map((e) => e[1]));
    const mhz = mid(clock.filter(([t]) => t >= each[0][0] && t <= each.at(-1)[0]).map((c) => c[1]));
    console.log(`${log.split('/').pop()} ${m[1]}: ${ms.toFixed(1)} ms at ${mhz} MHz = ${((ms * mhz) / 1000).toFixed(1)} million cycles`);
  }
}
