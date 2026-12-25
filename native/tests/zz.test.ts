import { readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { loadArda } from '../../tests/unit/map-helpers';
it('t', async () => { const m = await loadArda(); const S = '/tmp/claude-1000/s/233654653060/scratchpad/'; const has = new Map<number, number>(); m.serverId.forEach((v, r) => v && has.set(v, r));
 const names = new Map<string, number>(); m.names.forEach((n) => names.set(n, (names.get(n) ?? 0) + 1));
 const outs = (r: number) => { const o: number[] = []; for (let d = 0; d < 7; d++) for (let i = m.outStart[r * 7 + d]!; i < m.outStart[r * 7 + d + 1]!; i++) o.push(m.outTo[i]!); return o; };
 let txt = '';
 for (const who of ['me', 'mates']) { let steps = 0, unk = 0, byNext = 0, uniq = 0, noname = 0, two = 0, none = 0; const stretches: number[] = []; 
  for (const [k, w] of JSON.parse(readFileSync(S + 'walks.json', 'utf8')) as [string, [number, number, string | null][]][]) { if ((k === 'me') !== (who === 'me')) continue;
   let last: number | null = null; let from: number | null = null; 
   for (const [t, id, name] of w) { steps++; const r = has.get(id); if (r !== undefined) { last = r; if (from !== null) { stretches.push(t - from); from = null; } continue; }
    unk++; from ??= t; if (!name) { noname++; last = null; continue; } if (names.get(name) === 1) uniq++;
    const c = last === null ? [] : [...new Set(outs(last))].filter((q) => m.names[q] === name && !m.serverId[q]); if (c.length === 1) { byNext++; last = c[0]!; } else { c.length ? two++ : none++; last = null; } } }
  stretches.sort((a, b) => a - b); const q = (p: number) => stretches[Math.floor(stretches.length * p)]?.toFixed(1);
  txt += `${who}: steps ${steps} unknown ${unk} noname ${noname} uniqueName ${uniq} byNeighbour ${byNext} several ${two} none ${none}; stretches ${stretches.length} s: ${[.25, .5, .75, .9, .97].map(q)}\n`; }
 txt += `rooms ${m.roomCount} without server id ${[...m.serverId].filter((v) => !v).length}\n`; writeFileSync(S + 'zz.txt', txt); }, 60000);
