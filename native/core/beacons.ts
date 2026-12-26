// Where the plates stand that point to those of the group who are outside
// the map's picture: at its edge, on the line from its middle, beside each
// other and beside all else that lies on the map. Pure.

import type { Beacon } from '../../src/map/company';
import type { Rect } from '../../src/map/view';

/** From the picture's edge, and between two plates, px. */
const EDGE = 5;
const GAP = 4;
/** It looks for a free place in such steps, px. */
const STEP = 3;
/** Longer names are cut. */
export const NAME_MAX = 14;

/** As few of each name's first letters as tell them all apart. */
export function shortNames(names: readonly string[]): Map<string, string> {
  const all = [...new Set(names)];
  const low = all.map((n) => n.toLowerCase());
  return new Map(all.map((name, i) => {
    let n = 1;
    while (n < name.length && low.some((q, j) => j !== i && q.startsWith(low[i]!.slice(0, n)))) n++;
    return [name, name.slice(0, n)];
  }));
}

/** The one of the group that is meant, or what is to be said. */
export function whoIs(text: string, all: readonly { id: number; type: string; name: string; label: string | null }[]): { id: number } | string {
  const low = text.toLowerCase();
  const named = (q: { name: string; label: string | null }): string[] => [q.name, q.label ?? ''].map((n) => n.toLowerCase()).filter(Boolean);
  const same = all.filter((q) => named(q).includes(low));
  const found = same.length ? same : all.filter((q) => named(q).some((n) => n.startsWith(low)));
  const players = found.filter((q) => q.type !== 'npc');
  if (players.length === 1) return players[0]!;
  if (players.length) return `${text} may be ${players.map((q) => q.name).join(' or ')}.`;
  return found.length ? `${found[0]!.name} is only known while it is in your own room.` : `Nobody in your group is called ${text}.`;
}

export interface Plate extends Rect {
  id: number;
  text: string;
  /** The arrow is at its right end. */
  right: boolean;
}

/** Whether whole names have room: by how many there are, not by where, so that they do not come and go while the map moves. */
export const roomy = (widths: readonly number[], h: number, box: Rect): boolean =>
  Math.max(...widths) <= 0.4 * box.w && widths.reduce((a, w) => a + w + GAP, 0) <= 1.3 * box.w && widths.length * (h + GAP) <= 0.85 * box.h;

const meet = (a: Rect, b: Rect, m: number): boolean => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

/** The point `s` along the edge of a box `w` x `h`, clockwise from its upper left corner. */
function along(s: number, w: number, h: number): [number, number] {
  const all = 2 * (w + h);
  let q = ((s % all) + all) % all;
  if (q < w) return [q, 0];
  if ((q -= w) < h) return [w, q];
  if ((q -= h) < w) return [w - q, h];
  return [0, h - (q - w)];
}
/** Where the way (u, v) from its middle meets that edge. */
function meets(u: number, v: number, w: number, h: number): number {
  const f = Math.min(w / 2 / Math.max(1e-6, Math.abs(u)), h / 2 / Math.max(1e-6, Math.abs(v)));
  const [x, y] = [Math.min(w, Math.max(0, w / 2 + u * f)), Math.min(h, Math.max(0, h / 2 + v * f))];
  if (Math.abs(u) * h > Math.abs(v) * w) return u > 0 ? w + y : 2 * w + h + (h - y);
  return v < 0 ? x : w + h + (w - x);
}

/** `box`: the picture, less what is always taken at its edges; `taken`: what lies on it. One for whom there is no place is not in the answer. */
export function layPlates(list: readonly { b: Beacon; text: string; w: number }[], h: number, box: Rect, taken: readonly Rect[]): Plate[] {
  const out: Plate[] = [];
  for (const { b, text, w } of list) {
    const [iw, ih] = [box.w - w - 2 * EDGE, box.h - h - 2 * EDGE];
    if (iw < 0 || ih < 0) continue;
    const from = meets(b.u, b.v, iw, ih);
    const at = (s: number): Rect => {
      const [x, y] = along(s, iw, ih);
      return { x: Math.round(box.x + EDGE + x), y: Math.round(box.y + EDGE + y), w, h };
    };
    const free = (r: Rect): boolean => !taken.some((q) => meet(r, q, GAP)) && !out.some((q) => meet(r, q, GAP));
    for (let d = 0; d <= iw + ih; d += STEP) {
      const r = [at(from + d), at(from - d)].find(free);
      if (!r) continue;
      out.push({ ...r, id: b.id, text, right: Math.abs(b.u) < 0.02 ? r.x + w / 2 > box.x + box.w / 2 : b.u > 0 });
      break;
    }
  }
  return out;
}
