import { names, load } from './lib.mjs';
for (const block of ['m12', 'm13a', 'm13b', 'm14a', 'm14b', 'm15', 'm16a', 'm16b', 'm17', 'm17w', 'm18a', 'm18b', 'd17']) {
  let n = 0, bad = 0; const seen = {};
  for (const name of names(block)) {
    const d = load(block, name); if (!d.marks) continue; n++;
    const m = name.match(/^[A-Za-z0-9]+_r\d_(firefox0?|chromium)_(\w+?)_(.*)$/); if (!m) { console.log('  name?', name); continue; }
    const cand = m[3]; const tr = d.verify?.trial, te = d.verifyEnd?.trial; const env = d.env?.WC_TRIAL ?? '';
    const fl = (tr?.flags ?? []).join(','); const run = (tr?.awake?.running ?? []).join(','); const runE = (te?.awake?.running ?? []).join(',');
    const wxWant = /wxon|^wx/.test(cand) || (d.env?.WC_WEATHER === 'on'); const wx = d.verify?.weather;
    const probs = [];
    if (fl !== env.replace(/\+/g, ',').replace(/ /g, ',') && fl !== env) probs.push(`flags ${fl} != env ${env}`);
    const awakeWant = env.split(/[+, ]/).filter((x) => /^(spin|duty|tick|audio|worklet|mainping|burst|rafworker)/.test(x)).join(',');
    if (awakeWant !== run) probs.push(`running ${run} want ${awakeWant}`);
    if (run !== runE) probs.push(`running at end ${runE}`);
    if ((tr?.awake?.errors ?? []).length || (te?.awake?.errors ?? []).length) probs.push('errors ' + JSON.stringify(te?.awake?.errors));
    if (!!wx !== (d.env?.WC_WEATHER === 'on')) probs.push(`weather ${wx} env ${d.env?.WC_WEATHER}`);
    if (d.verify?.blink !== 'off') probs.push('blink ' + d.verify?.blink);
    if (tr?.awake?.crossOriginIsolated !== true) probs.push('coi ' + tr?.awake?.crossOriginIsolated);
    const key = `${m[2]}|${cand}`; (seen[key] ??= []).push(`${m[1]}: fl=[${fl}] defer=${JSON.stringify(te?.defer ?? null)} macro=${te?.macroRuns ?? '-'} wx=${JSON.stringify(te?.wx ?? null)} stops=${te?.awake?.stops} starts=${te?.awake?.starts} sends=${d.sends.length} loop=${d.injects?.length ?? 0}`);
    if (probs.length) { bad++; console.log('  !!', name, probs.join(' ; ')); }
  }
  console.log(block, 'browser runs', n, 'mismatches', bad);
  if (process.argv[2] === block) for (const k of Object.keys(seen).sort()) console.log('   ', k, '\n       ' + seen[k].join('\n       '));
}
