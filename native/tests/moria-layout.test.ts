import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { EXIT_FLAG } from '../../src/map/model';
import { LAYOUT } from '../core/map3d/areas/moria-layout';
import { BALROG, ROOMS, moriaClass, type MoriaClass } from '../core/map3d/areas/moria-rooms';

const map = await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2')));
const byExt = new Map([...map.extId].map((e, r) => [e, r] as const));
const all = Object.values(ROOMS).flat();
const put = new Map(LAYOUT.map(([e, x, y]) => [e, [x, y] as const]));
const STEP = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;

/** Every way n, s, e, w inside Moria: [from, to, direction, cells in the file, wrong side there, cells now, wrong side now, random]. */
function ways() {
  const inside = new Set(all);
  const out: { a: number; b: number; was: number; wasWrong: boolean; now: number; wrong: boolean; random: boolean }[] = [];
  for (const e of all) {
    const a = byExt.get(e)!;
    for (let d = 0; d < 4; d++) for (let k = map.outStart[a * 7 + d]!; k < map.outStart[a * 7 + d + 1]!; k++) {
      const b = map.outTo[k]!, f = map.extId[b]!;
      if (b === a || !inside.has(f)) continue;
      const at = (r: number) => put.get(map.extId[r]!) ?? ([map.x[r]!, map.y[r]!] as const);
      const [ox, oy] = [map.x[b]! - map.x[a]!, map.y[b]! - map.y[a]!];
      const [nx, ny] = [at(b)[0] - at(a)[0], at(b)[1] - at(a)[1]];
      const [vx, vy] = STEP[d]!;
      const long = (x: number, y: number) => Math.max(Math.abs(x), Math.abs(y));
      out.push({ a: e, b: f, was: long(ox, oy), wasWrong: ox * vx + oy * vy <= 0, now: long(nx, ny), wrong: nx * vx + ny * vy <= 0, random: (map.exitFlags[a * 7 + d]! & EXIT_FLAG.RANDOM) !== 0 });
    }
  }
  return out;
}

describe("Moria's layout", () => {
  it('has no two rooms on one cell', () => {
    const cells = all.map((e) => { const r = byExt.get(e)!; const [x, y] = put.get(e) ?? [map.x[r], map.y[r]]; return `${x},${y},${map.z[r]}`; });
    expect(new Set(cells).size).toBe(all.length);
  });
  it('makes no exit longer or newly wrong, and far fewer long', () => {
    const w = ways();
    expect(w.filter((q) => q.now > q.was || (q.wrong && !q.wasWrong))).toEqual([]);
    expect([w.filter((q) => q.was >= 8).length, w.filter((q) => q.now >= 8).length]).toEqual([50, 21]);
  });
  it('leaves only the explained exits on the wrong side', () => {
    // The mazes (the Deeps by random exits, the Devastation), the Battle Pit, the wade out of the lava, and the junction over Khoin's Traverse.
    const wrong = new Set(ways().filter((q) => q.wrong).map((q) => q.a));
    expect([...wrong].sort((a, b) => a - b)).toEqual([34381, 37442, 38151, 38537, 38538, 38539, 38540, 95842, 95843, 95936, 102678, 116587]);
  });
});

describe("Moria's classes", () => {
  it('give every room one class', () => {
    expect(all.length).toBe(1373);
    expect(new Set(all).size).toBe(1373);
    expect(all.filter((e) => !byExt.has(e))).toEqual([]);
  });
  it("put the Balrog's rooms in the lava or in his dry halls", () => {
    const of = new Set<MoriaClass | undefined>(BALROG.map(moriaClass));
    expect([...of].sort()).toEqual(['hall', 'lava']);
    expect(moriaClass(1)).toBeUndefined();
  });
});
