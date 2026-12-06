// per run: name, rule W (Firefox w/ weather) or T, weather frames, byRate, package W, client CPU
import fs from 'node:fs';
import { execSync } from 'node:child_process';
const [dir, rj] = process.argv.slice(2);
const w = {};
for (const l of execSync(`node /home/ole/proj/webcockpit/notes/research/latency/review/scripts/r5/wrule.mjs ${dir}`).toString().split('\n')) {
  const m = l.match(/^(\S+)\s.*rule W\s+([\d.-]+) \/\s*([\d.-]+)/); if (m) w[m[1]] = `${m[2]} / ${m[3]}`;
}
const j = JSON.parse(fs.readFileSync(rj));
for (const r of j.runs.sort((a, b) => a.name.replace(/_r\d_/, '').localeCompare(b.name.replace(/_r\d_/, '')))) {
  const wx = r.verifyEnd?.trial?.wx, x = wx?.x95;
  const t = w[r.name] ?? `${r.T?.median?.toFixed(1)} / ${r.T?.p90?.toFixed(1)}`;
  console.log(r.name.padEnd(40), 'T/W', t.padEnd(14), 'S2', `${r.S2?.median?.toFixed(1)}`.padEnd(6), 'fr', String(wx?.frames ?? '-').padEnd(5), JSON.stringify(x?.byRate ?? '').padEnd(28), 'posted', String(wx?.posted ?? '-').padEnd(5), 'W', r.sendsPhase?.packageW?.toFixed(1), 'cpu', r.sendsPhase?.clientCpuPct?.toFixed(0), 'pic/s', r.sendsPhase?.picturesPerS?.toFixed(0), (r.remarks ?? []).join(';').slice(0, 80));
}
