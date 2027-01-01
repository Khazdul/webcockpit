// Fog of war on the map's own thread: which rooms the character has been in,
// what else is to be seen for now, and the fog as a picture for the flat map
// (veil.ts) and as plain data for the looks in 3D (`FogNow`). The memory
// itself is the core's (keeper.ts); messages carry it (`ToFog`, `FromFog`).

import type { MapEvent } from '../../../src/map/protocol';
import type { MapData } from '../../../src/map/model';
import type { Scene } from '../../../src/map/scene';
import { Tracker } from '../../../src/map/tracking';
import type { View } from '../../../src/map/view';
import { type GL, texture } from '../map3d/gl';
import { Field, NEAR, SHOWN, beside } from './field';
import { ROW, roomsOf, rowsOf } from './memory';
import { Veil } from './veil';

export type ToFog =
  /** `live`: the game's own map, not a played run. `all`: everything is shown for the moment. */
  | { t: 'fog'; on: boolean; live: boolean; all: boolean }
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
  /** How clear it is at a point, 0..1, with `lift`. */
  at(x: number, y: number): number;
  /** Nothing is told of this room, whatever layer it is on. */
  hides(room: number): boolean;
  /** Another number whenever it looks otherwise. */
  turn: number;
}

/** How long the whole fog takes to come or go, s. */
const LIFT = 1.1;
const EMPTY = new Uint8Array(0);

export class Fog {
  private on = false;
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
  /** Shown for a while: marks, the way, friends. And where a typed step leads: as a room beside, till one is there. */
  private shown = new Set<number>();
  private ahead = new Set<number>();
  private known: number[] = [];
  /** For each map that is drawn (the file's; that of a place, ../map3d/areas.ts): where its rooms lie, and the picture of it. */
  private readonly fields = new Map<MapData, { field: Field; tex: WebGLTexture | null }>();
  private where: MapData | null = null;
  private get field(): Field | null {
    return (this.where && this.fields.get(this.where)?.field) ?? null;
  }
  private veil: Veil | null = null;
  private gl: GL | null = null;
  private lift = 1;
  /** Seconds since something happened. */
  private last = 0;
  private walker = new Tracker();
  /** For checks: nothing glides, the clock stands. */
  still = false;

  constructor(private readonly h: { post(m: FromFog): void; now(): number; redraw(): void; hash(): string }) {}

  // -------------------------------------------------------------- the memory

  take(m: ToFog): void {
    switch (m.t) {
      case 'fog':
        [this.on, this.live, this.all] = [m.on, m.live, m.all];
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
    this.forget();
    this.early.clear();
    this.shown.clear();
    this.ahead.clear();
    this.walker = new Tracker();
    this.read();
  }
  /** What the memory is on this map. */
  private read(more: readonly number[] = []): void {
    const { map } = this;
    this.seen = new Uint8Array(map?.roomCount ?? 0);
    this.count = 0;
    this.forget();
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
    const at = shine ? fresh.at(-1) : undefined;
    this.changed(fresh, at);
    this.beside(fresh.flatMap((r) => beside(map, r)), at);
    if (shine && this.on) this.h.redraw();
  }
  private changed(rooms: Iterable<number>, from?: number): void {
    for (const f of this.fields.values()) f.field.changed(rooms, from);
  }
  private beside(rooms: readonly number[], from?: number): void {
    const fresh = rooms.filter((r) => !this.seen[r]);
    for (const r of fresh) this.seen[r] = 2;
    if (!fresh.length) return;
    this.changed(fresh, from);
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
    return s === 1 ? 1 : this.shown.has(room) ? SHOWN : s === 2 || this.ahead.has(room) ? NEAR : 0;
  };
  /** The mouse is told nothing of this room. */
  hides(room: number): boolean {
    return this.on && this.live && !this.all && this.seen[room] !== 1 && !this.shown.has(room);
  }
  setScene(s: Scene): void {
    const { map } = this;
    if (!map) return;
    const now = new Set<number>();
    const ahead = new Set(s.path.filter((r) => this.seen[r] === 0));
    const add = (r: number | null | undefined): void => {
      if (typeof r === 'number' && r >= 0 && r < map.roomCount && this.seen[r] !== 1) now.add(r);
    };
    add(s.room);
    for (const m of s.members) add(m.room);
    for (const m of s.marks ?? []) if (m.alpha > 0) m.rooms.forEach(add);
    // (What the search draws over the map: core/map-over.ts.)
    const more = s as { route?: { rooms: readonly number[] }; pins?: readonly { room: number }[]; spot?: { room: number } };
    more.route?.rooms.forEach(add);
    more.pins?.forEach((p) => add(p.room));
    add(more.spot?.room);
    const was = this.shown;
    const other = [...now].filter((r) => !was.has(r)).concat([...was].filter((r) => !now.has(r)), [...ahead].filter((r) => !this.ahead.has(r)), [...this.ahead].filter((r) => !ahead.has(r)));
    if (!other.length) return;
    this.shown = now;
    this.ahead = ahead;
    this.changed(other);
  }

  // --------------------------------------------------------------- a picture

  /** Whether there is any fog to draw; the frame's part of the work, once a frame. `gl`: where it is drawn. */
  private turn = 0;
  private begin(gl: GL, view: View, where: MapData | null, flat = false): boolean {
    const now = this.h.now();
    const dt = this.still ? 9 : Math.min(0.1, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    const to = this.on && this.live && !this.all ? 0 : 1;
    if (this.lift !== to) this.lift = to > this.lift ? Math.min(to, this.lift + dt / LIFT) : Math.max(to, this.lift - dt / LIFT);
    if (!this.map || this.lift >= 1) {
      this.free();
      return false;
    }
    this.gl = gl;
    // (Whoever is not drawn stays as it was, till it is.)
    if (where !== this.where) this.turn++;
    this.where = where;
    let on = this.fields.get(where!);
    if (!on) this.fields.set(where!, (on = { field: new Field(where!, view.layer, this.level), tex: null }));
    const { field } = on;
    field.show(view.layer);
    const gliding = field.step(dt, flat);
    const part = field.taken();
    if (part && !on.tex) on.tex = texture(gl, { w: field.w, h: field.h, inner: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, data: field.bytes, mips: true });
    else if (part) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, on.tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, part.x, part.y, part.w, part.h, gl.RED, gl.UNSIGNED_BYTE, part.data);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    if (part || gliding || this.lift !== to) this.turn++;
    if (gliding || this.lift !== to) this.h.redraw();
    return true;
  }
  /** Over the flat map. */
  draw(gl: GL, view: View, w: number, h: number, dpr: number): void {
    if (!this.begin(gl, view, this.map, true)) return;
    (this.veil ??= new Veil(gl, this.map!)).draw({
      tex: this.fields.get(this.map!)!.tex!, field: this.field!, view, w, h, dpr,
      lift: this.lift * this.lift * (3 - 2 * this.lift),
    });
  }
  /** How clear it is on the flat map, as `draw` left it; null: there is no fog. */
  get clear(): Pick<FogNow, 'turn' | 'at'> | null {
    const { field: f, lift } = this;
    return f && { turn: this.turn, at: (x, y) => Math.max(lift, f.at(x, y)) };
  }
  /** For a look in 3D; null: there is none. */
  frame(gl: GL, view: View, where = this.map): FogNow | null {
    if (!this.begin(gl, view, where)) return null;
    const { lift } = this;
    const f = this.field!;
    return { turn: this.turn, tex: this.fields.get(where!)!.tex!, grid: [f.x0, f.y0, f.w, f.h], lift, at: (x, y) => Math.max(lift, f.at(x, y)), hides: (room) => this.hides(room) };
  }
  private forget(): void {
    for (const f of this.fields.values()) if (f.tex) this.gl?.deleteTexture(f.tex);
    this.fields.clear();
  }
  /** A map that is not drawn any more. */
  drop(where: MapData): void {
    const f = this.fields.get(where);
    if (f?.tex) this.gl?.deleteTexture(f.tex);
    this.fields.delete(where);
  }
  private free(): void {
    this.forget();
    this.veil?.dispose();
    this.veil = null;
  }
  dispose(): void {
    this.free();
  }
  /** So many rooms are in the memory (checks). */
  get remembered(): number {
    return this.rows.length / ROW;
  }
}
