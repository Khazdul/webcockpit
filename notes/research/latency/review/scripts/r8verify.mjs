// Does every run's verify line (read back from the page) agree with its label? Window size, DPR, build URL, MMapper state.
import { load, names, states } from './r8lib.mjs';
let bad = 0, n = 0; const sizes = {}, urls = {};
for (const b of ['m7', 'm8', 'm9', 'm10']) { const st = states(b); for (const name of names(b)) {
  const d = load(b, name), v = d.verify, e = d.env ?? {}, p = []; n++;
  const want = (c, what) => { if (!c) p.push(what); };
  if (d.marks) {
    want(v, 'no verify');
    if (v) {
      const wOn = /w-on|w-rain/.test(name);
      if (b === 'm9' || b === 'm10') { want(v.weather === wOn, `weather ${v.weather}`); want(v.weatherLayers === (wOn ? 2 : 0), `layers ${v.weatherLayers}`); want(v.clock?.sync === 'minute' && v.clock?.period === 'day', `clock ${JSON.stringify(v.clock)}`); want((v.stones?.n === 4) === /stones/.test(name), `stones ${v.stones?.n}`); }
      else want(v.weather === false, `weather ${v.weather}`);
      want(v.blink === (/blink|_bu_/.test(name) ? 'on' : 'off'), `blink ${v.blink}`);
      want(v.panes === (/nomap/.test(name) ? 'character,group,comm' : 'character,group,comm,map'), `panes ${v.panes}`);
      want(v.trial === null || v.trial === undefined, `trial ${v.trial}`);
      if (!/nomap/.test(name)) want(v.mapPx?.drawn > 1000, `map drawn ${v.mapPx?.drawn}`);
      want((e.WC_WEATHER === 'rain') === /w-rain/.test(name), `WC_WEATHER ${e.WC_WEATHER}`);
    }
    const k = `${d.mode} ${d.info?.w}x${d.info?.h}@${d.info?.dpr} pane ${d.marks.pane?.slice(0, 4).map(Math.round).join(',')}`; sizes[k] = (sizes[k] ?? 0) + 1;
    const u = `${b} ${/base/.test(name) || b === 'm8' ? 'base' : b === 'm7' ? 'built' : 'final'}: ${e.WC_URL ?? '(default 5412)'}`; urls[u] = (urls[u] ?? 0) + 1;
  } else {
    const mm = /mmapper/.test(name);
    want(!!d.mmapper === mm, `mmapper ${!!d.mmapper}`);
    if (mm) { want(d.mmapper.mapState === 'yes', `map ${d.mmapper.mapState}`); want(/hidden workspace 8/.test(d.mmapper.windows) && /hidden workspace 8/.test(d.mmapper.windowsEnd ?? d.mmapper.windows), `windows ${d.mmapper.windows} / ${d.mmapper.windowsEnd}`); want(d.mmapper.lines === 0 && (d.mmapper.other ?? []).length === 0, `lines ${d.mmapper.lines}`); want(!!e.WC_MMAPPER_ROOMS === /rooms/.test(name), 'rooms env'); }
    else want(!!e.WC_ROOMTEXT === /direct_rooms/.test(name), 'roomtext env');
  }
  const s = st.get(name); want(s && /locked=no dpms=1 ws=9/.test(s.state), `state ${s?.state}`); want(!s?.remarks.length, s?.remarks.join('|'));
  if (b === 'm10') want(new RegExp(`profile=${/performance/.test(name) ? 'performance' : 'balanced'} `).test(s.state), 'profile ' + s.state);
  if (p.length) { bad++; console.log(name, '::', p.join('; ')); }
} }
console.log(`${n} runs checked, ${bad} with a mismatch`); console.log(sizes); console.log(urls);
