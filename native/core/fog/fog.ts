// Fog of war on the map's own thread: which rooms the character has been in,
// what else is to be seen for now, and the fog as a picture for the flat map
// (veil.ts) and as plain data for the looks in 3D (`FogNow`). The memory
// itself is the core's (keeper.ts); messages carry it (`ToFog`, `FromFog`).

import type { MapEvent } from '../../../src/map/protocol';
import type { MapData } from '../../../src/map/model';
import type { Scene } from '../../../src/map/scene';
import { Tracker } from '../../../src/map/tracking';
import type { View } from '../../../src/map/view';
import type { FogLook } from '../lab';
import { type GL, texture } from '../map3d/gl';
import { Field, NEAR, SHOWN, beside } from './field';
import { ROW, roomsOf, rowsOf } from './memory';
import { MOMENTS, type Moment, Veil } from './veil';

export type ToFog =
  /** `live`: the game's own map, not a played run. `all`: everything is shown for the moment. */
  | { t: 'fog'; on: boolean; look: FogLook; live: boolean; all: boolean }
  /** Whose memory it is from now on, and what is in it; null: nobody is known yet. `fresh`: what is known here of the same one is forgotten. */
  | { t: 'fogWho'; who: string | null; rows: Uint8Array; fresh: boolean }
  /** A piece of a recorded run (memory.ts `movesIn`); `first`: a run begins. Answered by `fogRead`. */
  | { t: 'fogRun'; who: string; n: number; first: boolean; lines: string[] }
  /** Rooms MUME says the character knows of (GMCP Room.Known). */
  | { t: 'fogKnown'; ids: number[] };
export type FromFog =
  /** Rooms that were not in the memory, and how much of the map is seen now. */
  | { t: 'fogSeen'; who: string; rows: Uint8Array; count: number; of: number }
  | { t: 'fogRead'; n: number };

/** The fog for a look in 3D, a frame's: `bytes` as a texture (R8, linear) over the same grid as the land's. */
export interface FogNow {
  tex: WebGLTexture;
  grid: readonly [number, number, number, number];
  /** 1: the fog is gone, whatever the picture says. */
  lift: number;
  look: FogLook;
  /** Rooms entered for the first time just now, the newest first: their middles, and an age from 0 to 1 (1.3 s). Frames come by themselves while there are any. */
  moments: readonly Moment[];
  /** How clear it is at a point, 0..1, with `lift`. */
  at(x: number, y: number): number;
}

/** The mist drifts for so long after something has happened, s, and then so long until it is still. */
const DRIFT = 5;
const REST = 9;
/** Between two pictures while it only drifts, ms. */
const DRIFT_MS = 80;
/** How long the whole fog takes to come or go, s; and the light at a new room. */
const LIFT = 1.1;
const MOMENT = 1.3;
const EMPTY = new Uint8Array(0);

export class Fog {
  private on = false;
  private look: FogLook = 'mist';
  private live = true;
  private all = false;
  private map: MapData | null = null;
  private who: string | null = null;
  private stands = -1;
  /** The last one that was somebody. */
  private was: string | null = null;
  private rows: Uint8Array = EMPTY;
  /** By room: 1: been in, 2: beside one that has been, or known to MUME. */
  private seen = new Uint8Array(0);
  private count = 0;
  /** Been in before it was known who it is. */
  private readonly early = new Set<number>();
  /** Shown for a while: marks, the way, friends. */
  private shown = new Set<number>();
  private known: number[] = [];
  private field: Field | null = null;
  private tex: WebGLTexture | null = null;
  private veil: Veil | null = null;
  private gl: GL | null = null;
  private lift = 1;
  private time = 0;
  /** Seconds since something happened. */
  private quiet = 0;
  private last = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private moments: { x: number; y: number; at: number }[] = [];
  private walker = new Tracker();
  private viewed = '';
  private back: readonly number[] = [0, 0, 0];
  /** For checks: nothing glides, the clock stands. */
  still = false;

  constructor(private readonly h: { post(m: FromFog): void; now(): number; redraw(): void; hash(): string }) {}

  // -------------------------------------------------------------- the memory

  take(m: ToFog): void {
    switch (m.t) {
      case 'fog':
        [this.on, this.look, this.live, this.all] = [m.on, m.look, m.live, m.all];
        this.quiet = 0;
        return this.h.redraw();
      case 'fogWho':
        if (m.who === null) return void (this.who = null);
        {
          // (What was found here while this was on its way.)
          const mine = m.who === this.was && !m.fresh ? [...this.seen.keys()].filter((r) => this.seen[r] === 1) : [];
          if (m.who !== this.was) this.known = [];
          this.was = this.who = m.who;
          this.rows = m.rows;
          this.read(mine);
        }
        if (m.fresh && this.stands >= 0) this.early.add(this.stands);
        this.visit([...this.early]);
        this.early.clear();
        return this.h.redraw();
      case 'fogKnown':
        this.known.push(...m.ids);
        return this.beside(m.ids.flatMap((id) => this.map?.byServerId.get(id) ?? []));
      case 'fogRun': {
        if (this.map && m.who === this.who) this.visit(this.walked(m.first, m.lines), false);
        return this.h.post({ t: 'fogRead', n: m.n });
      }
    }
  }
  setMap(map: MapData | null): void {
    this.stands = -1; // (rooms are numbered anew)
    this.map = map;
    this.field = null;
    this.early.clear();
    this.shown.clear();
    this.walker = new Tracker();
    this.read();
  }
  /** What the memory is on this map. */
  private read(more: readonly number[] = []): void {
    const { map } = this;
    this.seen = new Uint8Array(map?.roomCount ?? 0);
    this.count = 0;
    this.field = null;
    if (!map) return;
    for (const r of new Set([...roomsOf(map, this.rows), ...more])) {
      this.seen[r] = 1;
      this.count++;
    }
    for (let r = 0; r < map.roomCount; r++) if (this.seen[r] === 1) for (const q of beside(map, r)) if (!this.seen[q]) this.seen[q] = 2;
    for (const id of this.known) {
      const r = map.byServerId.get(id);
      if (r !== undefined && !this.seen[r]) this.seen[r] = 2;
    }
    if (this.who !== null) this.h.post({ t: 'fogSeen', who: this.who, rows: EMPTY, count: this.count, of: map.roomCount });
  }
  /** The character stands in `room` (every one gone through, also while the map is hidden or the fog off). */
  here(room: number): void {
    if (!this.live) return;
    this.quiet = 0;
    this.stands = room;
    if (this.who === null) return void this.early.add(room);
    if (this.seen[room] !== 1) this.visit([room]);
  }
  private visit(rooms: readonly number[], shine = true): void {
    const { map } = this;
    if (!map || this.who === null) return;
    const fresh = rooms.filter((r, i) => this.seen[r] !== 1 && rooms.indexOf(r) === i);
    if (!fresh.length) return;
    for (const r of fresh) this.seen[r] = 1;
    this.count += fresh.length;
    const rows = rowsOf(map, fresh);
    const all = new Uint8Array(this.rows.length + rows.length);
    all.set(this.rows);
    all.set(rows, this.rows.length);
    this.rows = all;
    this.h.post({ t: 'fogSeen', who: this.who, rows, count: this.count, of: map.roomCount });
    this.field?.changed(fresh);
    this.beside(fresh.flatMap((r) => beside(map, r)));
    if (!shine || !this.on) return;
    const r = fresh.at(-1)!;
    this.moments = [{ x: map.x[r]! + 0.5, y: map.y[r]! + 0.5, at: this.h.now() }, ...this.moments].slice(0, MOMENTS);
    this.h.redraw();
  }
  private beside(rooms: readonly number[]): void {
    const fresh = rooms.filter((r) => !this.seen[r]);
    for (const r of fresh) this.seen[r] = 2;
    if (!fresh.length) return;
    this.field?.changed(fresh);
    this.h.redraw();
  }
  /** The rooms of a recorded walk, found as the tracker finds the player's. */
  private walked(first: boolean, lines: readonly string[]): number[] {
    const { map, walker } = this;
    if (first || walker.mapHash !== this.h.hash()) walker.setMap(map, this.h.hash());
    const events: MapEvent[] = [];
    lines.forEach((l, seq) => {
      const sp = l.indexOf(' ');
      try {
        const data: unknown = JSON.parse(l.slice(sp + 1));
        events.push({ k: 'gmcp', pkg: l.slice(0, 1).toLowerCase() === 'r' ? 'Room.Info' : 'Event.Moved', data, seq });
      } catch {
        // (A line that was cut off.)
      }
    });
    return [...new Set(walker.apply(events).infos.flatMap((i) => i.room ?? []))];
  }

  // ----------------------------------------------------------- what is shown

  /** 0 (never seen) .. 1. */
  private readonly level = (room: number): number => {
    const s = this.seen[room];
    return s === 1 ? 1 : this.shown.has(room) ? SHOWN : s === 2 ? NEAR : 0;
  };
  /** The mouse is told nothing of this room. */
  hides(room: number): boolean {
    return this.on && this.live && !this.all && this.seen[room] !== 1 && !this.shown.has(room);
  }
  setScene(s: Scene): void {
    const { map } = this;
    if (!map) return;
    const now = new Set<number>();
    const add = (r: number | null | undefined): void => {
      if (typeof r === 'number' && r >= 0 && r < map.roomCount && this.seen[r] !== 1) now.add(r);
    };
    add(s.room);
    s.path.forEach(add);
    for (const m of s.members) add(m.room);
    for (const m of s.marks ?? []) if (m.alpha > 0) m.rooms.forEach(add);
    // (What the search draws over the map: core/map-over.ts.)
    const more = s as { route?: { rooms: readonly number[] }; pins?: readonly { room: number }[]; spot?: { room: number } };
    more.route?.rooms.forEach(add);
    more.pins?.forEach((p) => add(p.room));
    add(more.spot?.room);
    const was = this.shown;
    const other = [...now].filter((r) => !was.has(r)).concat([...was].filter((r) => !now.has(r)));
    if (!other.length) return;
    this.shown = now;
    this.field?.changed(other);
  }
  setBackground(c: readonly number[]): void {
    this.back = c;
  }

  // --------------------------------------------------------------- a picture

  /** Whether there is any fog to draw; the frame's part of the work, once a frame. `gl`: where it is drawn. */
  private begin(gl: GL, view: View, drifts = true): boolean {
    clearTimeout(this.timer);
    const now = this.h.now();
    const dt = this.still ? 9 : Math.min(0.1, Math.max(0.001, (now - this.last) / 1000));
    this.quiet += this.still ? 0 : Math.min(1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const to = this.on && this.live && !this.all ? 0 : 1;
    if (this.lift !== to) this.lift = to > this.lift ? Math.min(to, this.lift + dt / LIFT) : Math.max(to, this.lift - dt / LIFT);
    if (!this.map || this.lift >= 1) {
      this.free();
      return false;
    }
    this.gl = gl;
    this.field ??= new Field(this.map, view.layer, this.level);
    this.field.show(view.layer);
    const gliding = this.field.step(dt);
    const part = this.field.taken();
    if (part && !this.tex) this.tex = texture(gl, { w: this.field.w, h: this.field.h, inner: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, data: this.field.bytes, mips: true });
    else if (part) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, part.x, part.y, part.w, part.h, gl.RED, gl.UNSIGNED_BYTE, part.data);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    // The map moved under the mouse: the mist wakes.
    const v = `${view.x},${view.y},${view.zoom}`;
    if (v !== this.viewed) this.quiet = Math.min(this.quiet, DRIFT * 0.6);
    this.viewed = v;
    const wind = this.still ? 0 : Math.min(1, Math.max(0, 1 - (this.quiet - DRIFT) / REST));
    this.time += dt * wind * wind;
    this.moments = this.moments.filter((m) => now - m.at < MOMENT * 1000);
    if (gliding || this.moments.length || this.lift !== to) this.h.redraw();
    else if (drifts && wind > 0) this.timer = setTimeout(this.h.redraw, DRIFT_MS);
    return true;
  }
  /** Over the flat map. */
  draw(gl: GL, view: View, w: number, h: number, dpr: number): void {
    if (!this.begin(gl, view)) return;
    const now = this.h.now();
    (this.veil ??= new Veil(gl)).draw({
      look: this.look, tex: this.tex!, field: this.field!, view, w, h, dpr, time: this.time, back: this.back,
      lift: this.lift * this.lift * (3 - 2 * this.lift),
      moments: this.fresh(),
    });
  }
  private fresh(): Moment[] {
    const now = this.h.now();
    return this.moments.map((m) => ({ x: m.x, y: m.y, age: (now - m.at) / (MOMENT * 1000) }));
  }
  /** For a look in 3D; null: there is none. */
  frame(gl: GL, view: View): FogNow | null {
    if (!this.begin(gl, view, false)) return null; // (nothing in 3D drifts)
    const { lift } = this;
    const f = this.field!;
    return { tex: this.tex!, grid: [f.x0, f.y0, f.w, f.h], moments: this.fresh(), lift, look: this.look, at: (x, y) => Math.max(lift, f.at(x, y)) };
  }
  private free(): void {
    if (this.tex) this.gl?.deleteTexture(this.tex);
    this.veil?.dispose();
    this.tex = this.veil = this.field = null;
    this.moments = [];
  }
  dispose(): void {
    clearTimeout(this.timer);
    this.free();
  }
  /** So many rooms are in the memory (checks). */
  get remembered(): number {
    return this.rows.length / ROW;
  }
}
