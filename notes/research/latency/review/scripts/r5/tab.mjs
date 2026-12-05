// node tab.mjs <block.out...>: group runs.mjs output by key (name without round): per round "order: med/p90 W cpu dout"
import fs from 'node:fs';
for (const file of process.argv.slice(2)) {
  const g = {};
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = l.match(/^\s*(\d+) (\S+) (\S+)\s+([\d.-]+) \/\s*([\d.-]+) n\s*(\d+) miss (\d+) (\{.*?\}) dout\s*([\d.-]+) \|\s*([\d.-]+) W cpu\s*([\d.-]+) pics\s*([\d.-]+)/); if (!m) continue;
    const key = m[3].replace(/^[A-Za-z0-9]+_(r\d|s\d+)_/, '');
    (g[key] ??= []).push(`#${m[1]} ${m[4]}/${m[5]} ${m[10]}W ${m[11]}% d${m[9]}${m[7] !== '0' ? ' miss' + m[7] : ''}`);
  }
  console.log('==', file);
  for (const k of Object.keys(g).sort()) console.log(k.padEnd(58), g[k].join('  |  '));
}
