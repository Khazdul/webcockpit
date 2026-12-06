// Every run of a block in time order: state line, flags against the name, sky (frames, by rate, switches, spells,
// posted, path), the text by S2 / S3 / rule W (browsers) or T (terminal), watts, CPU.
//   node runs.mjs <block> [filter]
import { runNames, log, kv, summarise, ms, f } from './lib.mjs';
const [block, filt = ''] = process.argv.slice(2);
const lg = log(block);
const rows = [];
for (const n of runNames(block).filter((x) => x.includes(filt))) {
  const r = summarise(block, n), L = lg.get(n);
  rows.push({ r, L, order: L?.order ?? 999 });
}
rows.sort((a, b) => a.order - b.order);
for (const { r, L } of rows) {
  const st = L?.state ?? '';
  const ln = `${st.slice(0, 8)} ${kv(st, 'bat') ?? '?'} ${kv(st, 'profile') ?? '?'} ${kv(st, 'locked') ?? '?'}`;
  let flagsNote = '';
  if (r.d.verify?.trial) {
    const fl = r.d.verify.trial.flags ?? [];
    const want = r.state === 'none' || r.state === 'wxoff' ? [] : r.state.replace(/^(strip|hide|nofront|noback)\+/, '').split('+');
    const sky = r.sky === 'off' ? null : `wx-sky:${r.sky}`;
    const ok = want.every((w) => fl.includes(w)) && (!sky || fl.includes(sky)) && (r.state === 'wxoff' ? r.d.verify.weather === false : r.d.verify.weather === true || r.mode === 'kitty');
    flagsNote = ok ? 'ok' : `FLAGS ${JSON.stringify(fl)} wx=${r.d.verify.weather}`;
  }
  const ph = (await import('./lib.mjs')).phase(r.d);
  const x = r.x95, wx = r.wx;
  const sky = x ? `fr ${String(wx.frames).padStart(4)} ${JSON.stringify(x.byRate).padEnd(32)} sw ${wx.switches ?? 0} sp ${x.spells} post ${String(wx.posted ?? 0).padStart(4)} shown ${String(wx.shown ?? 0).padStart(4)} path ${wx.shownPath ?? x.path}` : '';
  const txt = r.S2 ? `S2${ms(r.S2)} S3${ms(r.S3)} W${ms(r.W)} first${ms(r.first)} dout${f(r.dout)} miss ${r.miss} differ ${r.differ}` : `T${ms(r.T)}`;
  console.log(`${r.name.padEnd(48)} ${ln} ${flagsNote.padEnd(3)} ${txt} pkgW${f(ph.W)} cores${f(ph.cores)} gfx${f(ph.gfx)} cpu${f(ph.cpu, 5, 0)} ${sky}`);
}
