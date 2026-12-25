// The flat map's names, in its own letters and on its own plates, laid out for
// the picture they are in: the lands from afar, the towns and rivers nearer,
// then signs and doors; none over another, none cut by the fog, and they come
// and go softly. What is worked out holds while the map is dragged: it is done
// again only for another scale, another layer or when somebody has moved.
// The same rules as the names in 3D have (../map3d/labels.ts).

import { INFOMARK_CLASS, INFOMARK_SCALE, INFOMARK_TYPE, type MapData } from '../../../src/map/model';
import type { MapText } from '../../../src/map/render/connections';
import { FONT_STRIDE, type FontMetrics, FontVerts, layoutText, measureText } from '../../../src/map/render/font';
import { infomarkColor } from '../../../src/map/render/infomarks';
import { type RGBA, WHITE, textColor, withAlpha } from '../../../src/map/render/palette';
import { type View, pxPerRoom } from '../../../src/map/view';
import { Taken, landNames } from '../map3d/labels';

/** A name and where it belongs. */
export interface FlatName {
  text: MapText;
  kind: 'realm' | 'land' | 'sign' | 'door';
  /** Seen from this many CSS px a room, to this many. */
  from: number;
  to: number;
  /** The least matters most. */
  rank: number;
  /** It comes where another of the same name ends. */
  next?: boolean;
}

const DARK: RGBA = [0.03, 0.035, 0.04, 1];
const CREAM: RGBA = [1, 0.953, 0.855, 1];
/** As they were: signs and door names begin here (webgl.ts' cutoffs, at 44 px). */
const SIGNS_FROM = 11;
const DOORS_FROM = 17.6;
/** All of them: before, only those about the player and the mouse (rooms). */
const DOORS_ALL = 30;
const ABOUT = 7.5;

/** Every name of the map, those that matter most first; the doors' are given, as the map's meshes know them. */
export function flatNames(map: MapData, doors: readonly MapText[]): FlatName[] {
  const out: FlatName[] = [];
  const steps = landNames(map, (r) => map.terrain[r] === 13 || map.terrain[r] === 14);
  let at = steps.next();
  while (!at.done) at = steps.next();
  for (const n of at.value) {
    out.push({ text: { x: n.x, y: n.y, z: 0, text: n.text, fg: CREAM, bg: null, center: true }, kind: n.hand, from: n.from, to: n.to, rank: n.rank });
  }
  // (A sign that says what a land's name says beside it comes when that goes.)
  const lands = new Map(at.value.filter((n) => n.hand === 'land').map((n) => [n.text.toLowerCase(), n]));
  const im = map.infomarks;
  for (let i = 0; i < im.count; i++) {
    if (im.type[i] !== INFOMARK_TYPE.TEXT || !im.text[i]!.trim()) continue;
    const cls = im.cls[i]!;
    const text = im.text[i]!;
    const color = withAlpha(infomarkColor(im.type[i]!, cls), 0.55);
    const name = INFOMARK_CLASS[cls];
    const minor = /altar|maze|jail|^MAHAL|WAY$|AREA$|STAIR|zone|area/i.test(text);
    const town = name === 'locality' && !minor;
    const same = im.z1[i] === 0 ? lands.get(text.trim().toLowerCase()) : undefined;
    out.push({
      text: { x: im.x1[i]! / INFOMARK_SCALE, y: im.y1[i]! / INFOMARK_SCALE, z: im.z1[i]!, text, fg: textColor(color), bg: color, italic: cls === 8, underline: cls === 9, angle: im.angle[i]! },
      kind: 'sign',
      from: same ? same.to : town ? 5.5 : name === 'river' ? 8 : SIGNS_FROM,
      to: 1e9,
      next: !!same,
      rank: town ? 10 : name === 'river' ? 100 : text.length > 24 ? 700 : name === 'mob' ? 400 : 500,
    });
  }
  for (const at of doors) {
    // At its door, over the edge between the rooms, and not over what stands in the room it leads from.
    const [i, j] = [at.x - Math.floor(at.x), at.y - Math.floor(at.y)];
    const is = (y: number): boolean => Math.abs(i - 0.6) < 0.01 && Math.abs(j - y) < 0.01;
    const text = is(0.55) ? { ...at, x: at.x + 0.4, y: at.y + 0.13 } : is(0.7) ? { ...at, x: at.x - 0.6, y: at.y - 0.02 } : is(0.35) ? { ...at, x: at.x - 0.1, y: at.y - 0.2 } : at;
    out.push({ text, kind: 'door', from: DOORS_ALL, to: 1e9, rank: 450 });
  }
  return out.sort((a, b) => a.rank - b.rank);
}

/** A name's letters about its place, and the box they fill (device px, y up). */
interface Written {
  verts: Float32Array;
  l: number;
  r: number;
  b: number;
  t: number;
}
/** Larger than the map's letters by this, and what is between them (parts of the letters' height). */
const LARGE = { realm: { size: 1.36, wide: 0.24 }, land: { size: 1.12, wide: 0.17 } } as const;

export function write(fm: FontMetrics, n: FlatName, light: boolean): Written {
  const v = new FontVerts();
  const { text } = n;
  if (n.kind === 'realm' || n.kind === 'land') {
    const { size, wide } = LARGE[n.kind];
    const letters = [...text.text.toUpperCase()];
    const gap = wide * fm.lineHeight;
    const long = letters.reduce((s, c) => s + measureText(fm, c) + gap, -gap);
    const rim = Math.max(1, fm.lineHeight / 18);
    const layer = (fg: RGBA, dx: number, dy: number): void => {
      let x = -long / 2;
      for (const c of letters) {
        const from = v.data.length;
        layoutText(fm, { ...text, text: c, fg, center: false }, v);
        for (let i = from; i < v.data.length; i += FONT_STRIDE) {
          v.data[i + 9] = (v.data[i + 9]! + x) * size + dx;
          v.data[i + 10] = (v.data[i + 10]! - fm.lineHeight * 0.3) * size + dy;
        }
        x += measureText(fm, c) + gap;
      }
    };
    // A soft shade, and a firm rim in it: read on snow and black alike.
    for (const [far, a, turn] of [[4.2, 0.11, 0.2], [2.8, 0.2, 0], [1.4, 0.75, 0]] as const) {
      const halo = withAlpha(light ? WHITE : DARK, a);
      for (let k = 0; k < 8; k++) layer(halo, Math.cos(k * 0.7854 + turn) * far * rim, Math.sin(k * 0.7854 + turn) * far * rim);
    }
    layer(light ? DARK : CREAM, 0, 0);
  } else {
    // (On a light ground the plates are whole: white letters on a pale red are not read.)
    const bg = text.bg && light ? withAlpha(text.bg, n.kind === 'door' ? 0.72 : 0.9) : text.bg;
    layoutText(fm, { ...text, bg }, v);
  }
  const verts = Float32Array.from(v.data);
  let [l, r, b, t] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < verts.length; i += FONT_STRIDE) {
    const [x, y] = [verts[i + 9]!, verts[i + 10]!];
    [l, r, b, t] = [Math.min(l, x), Math.max(r, x), Math.min(b, y), Math.max(t, y)];
  }
  return { verts, l, r, b, t };
}

/** The picture the names are for. */
export interface Eye {
  view: View;
  /** CSS px, and device px to one. */
  w: number;
  h: number;
  dpr: number;
  light: boolean;
  /** Rooms with a token in them. */
  tokens: readonly number[];
  /** The player's room and the one under the mouse; -1: none. */
  you: number;
  over: number;
  /** How clear it is at a place (0..1), and another number when it has changed; null: no fog. */
  fog: { turn: number; at(x: number, y: number): number } | null;
}

interface Shown {
  /** How much of it is seen, how much is to be, and how far it is moved up, CSS px, now and at last. */
  a: number;
  want: number;
  up: number;
  to: number;
}
/** How much of the picture's size beyond its edges is laid out too. */
const ROUND = 0.35;

export class FlatNames {
  private map: MapData | null = null;
  private names: FlatName[] = [];
  private readonly written = new Map<FlatName, Written>();
  private font: FontMetrics | null = null;
  private light = false;
  private readonly seen = new Map<FlatName, Shown>();
  private laid = '';
  /** The part of the map that is laid out, rooms. */
  private box = { l: 0, r: -1, b: 0, t: -1 };
  private drawn = '';
  private verts = new Float32Array(0);

  setMap(map: MapData | null, doors: readonly MapText[]): void {
    this.map = map;
    this.names = map ? flatNames(map, doors) : [];
    this.written.clear();
    this.seen.clear();
    this.laid = this.drawn = '';
  }

  /** `changed`: `verts` are others than last time; `on`: some are still on their way. */
  step(fm: FontMetrics, e: Eye, dt: number, still: boolean): { verts: Float32Array | null; on: boolean } {
    const { map } = this;
    if (!map) return { verts: null, on: false };
    if (fm !== this.font || e.light !== this.light) {
      this.written.clear();
      [this.font, this.light, this.laid, this.drawn] = [fm, e.light, '', ''];
    }
    const { view: v } = e;
    const s = pxPerRoom(v.zoom, v.layer);
    const [hw, hh] = [e.w / 2 / s, e.h / 2 / s];
    const now = `${s}|${v.layer}|${e.dpr}|${e.w}|${e.h}|${e.fog ? e.fog.turn : ''}|${e.tokens.join()}|${s >= DOORS_FROM * 0.97 && s < DOORS_ALL ? `${e.you},${e.over}` : ''}`;
    const { box } = this;
    if (now !== this.laid || v.x - hw < box.l || v.x + hw > box.r || v.y - hh < box.b || v.y + hh > box.t) {
      const [px, py] = [Math.max(2, hw * ROUND * 2), Math.max(2, hh * ROUND * 2)];
      this.box = { l: v.x - hw - px, r: v.x + hw + px, b: v.y - hh - py, t: v.y + hh + py };
      this.lay(fm, e, s);
      this.laid = now;
    }
    let on = false;
    let other = false;
    const go = 1 - Math.exp(-dt * 14);
    for (const [n, q] of this.seen) {
      if (q.a === q.want && q.up === q.to) continue;
      other = true;
      q.a = still ? q.want : q.want > q.a ? Math.min(q.want, q.a + dt * 6) : Math.max(q.want, q.a - dt * 8);
      q.up = still || Math.abs(q.to - q.up) < 0.4 ? q.to : q.up + (q.to - q.up) * go;
      if (q.a === 0 && q.want === 0) this.seen.delete(n);
      else if (q.a !== q.want || q.up !== q.to) on = true;
    }
    const drawn = `${this.laid}|${this.box.l}|${this.box.b}`;
    if (!other && drawn === this.drawn) return { verts: null, on: false };
    this.drawn = drawn;
    this.dpr = e.dpr;
    return { verts: this.gather(fm, e.dpr), on };
  }

  private of(fm: FontMetrics, n: FlatName): Written {
    let w = this.written.get(n);
    if (!w) this.written.set(n, (w = write(fm, n, this.light)));
    return w;
  }

  /** Who is seen, and where. (Px of the whole map at this scale: nothing here knows how it is dragged.) */
  private lay(fm: FontMetrics, e: Eye, s: number): void {
    const { box } = this;
    const { layer } = e.view;
    const map = this.map!;
    const [names, people] = [new Taken(), new Taken()];
    for (const r of e.tokens) {
      if (r < 0 || r >= map.roomCount || map.z[r] !== layer) continue;
      // (From afar they are a ring and dots of a least size: map-over.ts.)
      people.round((map.x[r]! + 0.5) * s, -(map.y[r]! + 0.5) * s, Math.max(s * 0.4, s < 20 ? s / 2 + (r === e.you ? 6 : 3) : 0));
    }
    const at = (r: number): readonly [number, number, number] | null => (r >= 0 && r < map.roomCount && map.z[r] === layer ? [map.x[r]! + 0.5, map.y[r]! + 0.5, r === e.you ? ABOUT : 1.6] : null);
    const near = [at(e.you), at(e.over)];
    const about = (x: number, y: number): boolean => near.some((q) => q && Math.abs(q[0] - x) < q[2] && Math.abs(q[1] - y) < q[2]);
    const gone = new Set(this.seen.keys());
    for (const n of this.names) {
      const { x, y, z } = n.text;
      if (z !== layer || x < box.l || x > box.r || y < box.b || y > box.t) continue;
      const had = this.seen.get(n);
      // (A little slack, so that one that has come stays while the scale trembles.)
      const from = n.kind === 'door' && s < DOORS_ALL && s >= DOORS_FROM * 0.97 && about(x, y) ? DOORS_FROM : n.from;
      // (A land's name has none: it comes where the greater one of the same land ends, and never beside it.)
      if (s < from * (had?.want && n.kind !== 'land' && !n.next ? 0.97 : 1) || s >= n.to) continue;
      if (e.fog && e.fog.at(x, y) <= 0.55) continue;
      const w = this.of(fm, n);
      const d = e.dpr;
      const [X, Y] = [x * s, -y * s];
      const [l, r, t, b] = [X + w.l / d, X + w.r / d, Y - w.t / d, Y - w.b / d];
      const line = b - t + 1;
      const pad = n.kind === 'land' || n.kind === 'realm' ? 7 : 1;
      const ups = n.text.angle ? [0] : pad > 1 ? [0, line, -line, line * 1.6, -line * 1.6] : [0, line * 0.5, -line * 0.5, line, -line, line * 1.7, -line * 1.7];
      const free = (on: Taken, up: number, air: number): boolean => on.free(l - pad - air, t - up - air, r + pad + air, b - up + air);
      const fits = (up: number, air: number): boolean => free(names, up, air) && free(people, up, air);
      let up: number | undefined;
      // (Where it stood it stays as long as it can: nothing jumps about.)
      if (had?.want && had.to !== 0 && fits(had.to, -1) && !fits(0, 4)) up = had.to;
      else up = ups.find((q) => fits(q, had?.want && q === had.to ? -1 : 0));
      // (Over a token rather than not at all, as it was: a door's name is needed where one stands.)
      up ??= pad > 1 ? undefined : ups.find((q) => free(names, q, 0));
      if (up === undefined) continue;
      names.add(l - pad, t - up, r + pad, b - up);
      gone.delete(n);
      if (had) [had.want, had.to] = [1, up];
      else this.seen.set(n, { a: 0, want: 1, up, to: up });
    }
    for (const n of gone) this.seen.get(n)!.want = 0;
  }

  /** The plates of the names that are seen: place, colour and strength, box about the place (device px, y up). For the ground they are on: marks.ts. */
  plates(): Float32Array {
    const out: number[] = [];
    for (const [n, q] of this.seen) {
      const w = this.written.get(n);
      const { bg, x, y, z, angle } = n.text;
      if (!w || !bg || angle) continue;
      const up = Math.round(q.up * this.dpr);
      out.push(x, y, z, bg[0], bg[1], bg[2], q.a, w.l, w.b + up, w.r, w.t + up);
    }
    return new Float32Array(out);
  }

  private dpr = 1;
  private gather(fm: FontMetrics, dpr: number): Float32Array {
    let n = 0;
    for (const q of this.seen.keys()) n += this.of(fm, q).verts.length;
    if (this.verts.length < n) this.verts = new Float32Array(Math.ceil(n * 1.3));
    const out = this.verts;
    let at = 0;
    for (const [name, q] of this.seen) {
      const { verts } = this.of(fm, name);
      out.set(verts, at);
      const up = Math.round(q.up * dpr);
      if (q.a < 1 || up) {
        for (let i = at; i < at + verts.length; i += FONT_STRIDE) {
          out[i + 6]! *= q.a;
          out[i + 10]! += up;
        }
      }
      at += verts.length;
    }
    return out.subarray(0, at);
  }
}

/** The rooms with somebody's token in them. */
export function peopled(room: number | null, members: readonly { room: number | null }[]): number[] {
  return [...new Set([room, ...members.map((m) => m.room)].filter((r): r is number => r !== null && r >= 0))];
}
