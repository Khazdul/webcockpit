// Where the group's names stand on the flat map, and the labels of marks:
// beside their own token, never over another's, over a label or over each
// other. The names of one room keep together. Where they stood they stay as
// long as they can. Pure.

import type { SceneLabel } from '../../../src/map/render/characters';
import { FONT_STRIDE, type FontMetrics, FontVerts, layoutText } from '../../../src/map/render/font';
import { textColor, withAlpha } from '../../../src/map/render/palette';
import { Taken } from '../map3d/labels';

/** What the names are laid out for: the picture in CSS px, a room's size in it, and what they give way to (its middle and how far it reaches, y down). */
export interface Around {
  w: number;
  h: number;
  dpr: number;
  s: number;
  tokens: readonly (readonly [x: number, y: number, reach: number])[];
  /** The room (`SceneLabel.room`) of the one whom the view follows: the name there keeps its place over the token. */
  led?: string;
}

interface Line {
  verts: Float32Array;
  w: number;
  /** Below its place, CSS px. */
  low: number;
  l: number;
}

/** The sides, in the order they are tried: across, and up (1: over the token, -1: under it, 0: beside), and whole lines farther. */
const SIDES = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, -1, 0], [1, 0, 0.6], [-1, 0, 0.6], [1, 0, -0.6], [-1, 0, -0.6], [0, 1, 1.1], [1, 0, 1.4], [-1, 0, 1.4], [1, 0, -1.4], [-1, 0, -1.4], [0, 1, 2.2], [0, -1, 1.1]] as const;

export class GroupNames {
  private readonly stood = new Map<string, number>();
  private readonly lines = new Map<string, Line>();
  private font: FontMetrics | null = null;
  private dpr = 0;

  private line(fm: FontMetrics, dpr: number, t: SceneLabel): Line {
    if (fm !== this.font || dpr !== this.dpr) {
      this.lines.clear();
      [this.font, this.dpr] = [fm, dpr];
    }
    const key = `${t.text}|${t.color.join()}`;
    let q = this.lines.get(key);
    if (!q) {
      if (this.lines.size > 200) this.lines.clear();
      const v = new FontVerts();
      layoutText(fm, { x: 0, y: 0, z: 0, text: t.text, fg: textColor(t.color), bg: withAlpha(t.color, 0.78), center: true }, v);
      let [l, r, low] = [Infinity, -Infinity, Infinity];
      for (let i = 0; i < v.data.length; i += FONT_STRIDE) [l, r, low] = [Math.min(l, v.data[i + 9]!), Math.max(r, v.data[i + 9]!), Math.min(low, v.data[i + 10]!)];
      this.lines.set(key, (q = { verts: Float32Array.from(v.data), w: (r - l) / dpr, low: -low / dpr, l: l / dpr }));
    }
    return q;
  }

  /** Writes them, and says where each stands (for tests). */
  lay(fm: FontMetrics, labels: readonly SceneLabel[], e: Around, out: FontVerts): { text: string; l: number; t: number; r: number; b: number }[] {
    const taken = new Taken();
    for (const [x, y, q] of e.tokens) taken.round(x, y, q);
    // (The marks' first: there are few, and the group gives way to them.)
    const blocks = new Map<string, SceneLabel[]>();
    for (const t of [...labels.filter((q) => q.mark), ...labels.filter((q) => !q.mark)]) {
      const key = `${t.mark ? 'm' : 'g'}${t.room.join()}`;
      const b = blocks.get(key);
      if (b) b.push(t);
      else blocks.set(key, [t]);
    }
    const high = (fm.lineHeight + 1) / e.dpr;
    const said: { text: string; l: number; t: number; r: number; b: number }[] = [];
    const led = `g${e.led ?? ''}`;
    const mine = blocks.get(led);
    for (const [room, list] of mine ? new Map([[led, mine], ...blocks]) : blocks) {
      const all = list.map((t) => this.line(fm, e.dpr, t));
      const first = list[0]!;
      const wide = Math.max(...all.map((q) => q.w));
      const tall = high * list.length;
      const box = ([across, up, on]: (typeof SIDES)[number]): [number, number, number, number] => {
        const l = across === 0 ? first.x - wide / 2 : across > 0 ? first.x + first.up + 1 : first.x - first.up - 1 - wide;
        const t = (up === 0 ? first.y - tall / 2 : up > 0 ? first.y - first.up - tall : first.y + first.up) - on * high;
        return [l, up < 0 ? t + 2 * on * high : t, l + wide, (up < 0 ? t + 2 * on * high : t) + tall];
      };
      const fits = (k: number): boolean => {
        const [l, t, r, b] = box(SIDES[k]!);
        return l >= 1 && t >= 1 && r <= e.w - 1 && b <= e.h - 1 && taken.free(l, t, r, b);
      };
      const key = list.map((t) => t.text).join('|');
      const had = this.stood.get(key);
      let k = room === led ? 0 : had !== undefined && fits(had) ? had : SIDES.findIndex((_, i) => fits(i));
      if (k < 0) k = 0;
      if (this.stood.size > 200) this.stood.clear();
      this.stood.set(key, k);
      const at = box(SIDES[k]!);
      taken.add(...at);
      const across = SIDES[k]![0];
      all.forEach((q, i) => {
        const l = across === 0 ? first.x - q.w / 2 : across > 0 ? at[0] : at[2] - q.w;
        const bottom = at[3] - i * high;
        const [x, y] = [(l - q.l) * e.dpr, (bottom - q.low) * e.dpr];
        for (let v = 0; v < q.verts.length; v += FONT_STRIDE) {
          const from = out.data.length;
          for (let c = 0; c < FONT_STRIDE; c++) out.data.push(q.verts[v + c]!);
          out.data[from] = Math.round(x);
          out.data[from + 1] = Math.round(y);
        }
        said.push({ text: list[i]!.text, l, t: bottom - high, r: l + q.w, b: bottom });
      });
    }
    return said;
  }
}
