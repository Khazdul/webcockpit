// The others of the group on the map, in the map's thread: which way each one
// outside the picture is (the pane draws the plates: beacons.ts), and whom the
// view follows instead of the player. Their places are what `Group.*` says
// (src/map/group.ts): a room of the map, or none that it knows.

import { Screen } from './render/characters';
import type { SceneMember } from './scene';
import { AWAY, OVER_MS, type View } from './view';
import type { MapWorkerCore } from './worker/core';

/** The player's own number here (the group's begin at 1). */
export const YOU = -1;
export interface Beacon {
  id: number;
  name: string;
  /** 0xRRGGBB, as their ring on the map. */
  color: number;
  /** The way there from the picture's middle, px right and down, one long. */
  u: number;
  v: number;
  /** On a layer over the one in view (1), under it (-1). */
  up: number;
  /** The room's name; '': not seen yet. */
  place: string;
  /** They are on another map than the one that is drawn, which is called so: there is no way there on this one (`u`, `v` and `up` say nothing). */
  on?: string;
}
export interface Led { id: number; name: string; color: number }
/** `with`: the view goes where they go. `left`: they are no longer in the group; `lost`: in no room that the map knows; the view stays a while, then goes home. */
export type LedState = 'with' | 'left' | 'lost';
export type ToCompany = { t: 'company'; id: number | null };
export type FromCompany = { t: 'beacons'; list: Beacon[]; /** The picture is another now: nothing glides there from where it stood. */ cut?: true } | { t: 'company'; led: Led | null; state: LedState };

/** The view stays so long at the place of one who has left the group, or is somewhere the map does not know, ms. */
export const LEFT_MS = 5000;
export const LOST_MS = 20_000;
/** So long the map stays with them though the player walks: a quarter of the steps in recorded runs go to rooms whose number the map file has not, and half of those stretches are over by then. */
export const DOUBT_MS = 5000;
/** The plates are told where to stand so often, ms. */
const TELL_MS = 30;
/** The hand has dragged the map away when it has gone so far, CSS px (one that clicks trembles). */
const DRAG_PX = 16;

/** What it needs of guide.ts, which moves the view. */
export interface Mover {
  /** The view goes there, near by gliding, far by fading over. */
  visit(room: number): void;
  /** Whom it follows is in this room now. */
  track(room: number): void;
  home(): void;
  hides(room: number): boolean;
}
/** How the map in 3D sees it: the way to (x, y, z) from the picture's middle, or null when it is in the picture. */
export type Outside = (x: number, y: number, z: number) => { u: number; v: number } | null;

/** The same on the flat map. */
export function outsideFlat(view: View, w: number, h: number): Outside {
  const s = new Screen(view, w, h);
  return (x, y, z) => {
    if (s.roomVisible(x, y, z, 12)) return null;
    const p = s.project([x + 0.5, y + 0.5, z]);
    return p ? { u: p[0] - w / 2, v: p[1] - h / 2 } : { u: x + 0.5 - view.x, v: view.y - y - 0.5 };
  };
}

export class Company {
  private led: (Led & { room: number }) | null = null;
  private state: LedState = 'with';
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dragged = 0;
  /** Since when it is so. */
  private since = 0;

  constructor(private readonly core: MapWorkerCore, private readonly post: (m: FromCompany) => void, private readonly now: () => number, private readonly mover: Mover) {}

  /** The view is another's, not the player's. */
  get on(): boolean {
    return this.led !== null;
  }
  get room(): number | null {
    return this.led?.room ?? null;
  }
  private get members(): readonly SceneMember[] {
    return this.scene()?.members ?? this.core.tracker.current.members;
  }

  /** From the pane: this one is followed from now on; null: the player again. */
  choose(id: number | null): void {
    if (id === null || id === YOU) return this.mover.home();
    const m = this.members.find((q) => q.id === id && !q.npc);
    if (!m) return;
    const led = { id, name: m.text, color: m.color };
    if (!this.known(m.room)) {
      // (The view stays whose it is.)
      if (!this.led) this.say({ led, state: 'lost' }, () => this.post({ t: 'company', led: null, state: 'with' }));
      return;
    }
    this.core.handle({ t: 'follow', on: false });
    this.led = { ...led, room: m.room };
    this.say({ led, state: 'with' });
    this.mover.visit(m.room);
  }
  /** Nobody is followed but the player. The view stays where it is. */
  end(): void {
    if (!this.led) return this.timer === null ? undefined : this.say({ led: null, state: 'with' });
    this.led = null;
    const { view } = this.core;
    this.core.handle({ t: 'follow', on: true });
    this.core.view = view;
    this.say({ led: null, state: 'with' });
  }
  private say(m: { led: Led | null; state: LedState }, then?: () => void, ms = LEFT_MS): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = then ? setTimeout(() => ((this.timer = null), then()), ms) : null;
    this.state = m.state;
    this.since = this.now();
    this.post({ t: 'company', ...m });
  }
  private known(room: number | null): room is number {
    return room !== null && room >= 0 && room < (this.core.map?.roomCount ?? 0);
  }

  /** The game has said something: is the one who is followed elsewhere now? `cut`: the line is gone, and with it all that is known of others. */
  heard(cut = false): void {
    const { led } = this;
    if (!led) return;
    if (cut) return this.mover.home();
    const all = this.core.tracker.current.members;
    const m = all.find((q) => q.id === led.id && q.text === led.name) ?? all.find((q) => !q.npc && q.text === led.name);
    const state: LedState = !m ? 'left' : this.known(m.room) ? 'with' : 'lost';
    if (m) led.id = m.id;
    if (state === 'with' && m!.room !== led.room) {
      led.room = m!.room!;
      this.mover.track(led.room);
    }
    if (state === this.state) return;
    const { id, name, color } = led;
    this.say({ led: { id, name, color }, state }, state === 'with' ? undefined : () => this.mover.home(), state === 'left' ? LEFT_MS : LOST_MS);
  }
  /** The player has walked. True: the view is not to be moved for that. */
  walked(): boolean {
    if (!this.led) return false;
    // (Nobody is there to be followed: it goes home now.)
    if (this.state === 'left' || (this.state === 'lost' && this.now() - this.since > DOUBT_MS)) this.mover.home();
    return true;
  }
  /** The hand is on the map; it has dragged it. */
  held(): void {
    this.dragged = 0;
  }
  pulled(dx: number, dy: number): void {
    this.dragged += Math.hypot(dx, dy);
    if (this.dragged > DRAG_PX) this.end();
  }

  // ---------------------------------------------------- who is outside the picture

  /** Set by native/core/map.ts: the scene as it is drawn (the colours, who is shown), and the map in 3D's eye. */
  scene: () => { room: number | null; color: number; members: readonly SceneMember[] } | null = () => null;
  outside: (() => Outside) | null = null;
  /** Set by native/core/map.ts, whose places have maps of their own: what the map is called that has this room. */
  elsewhere: (room: number) => string = () => '';
  private told = '[]';
  private last = -Infinity;
  private later: ReturnType<typeof setTimeout> | null = null;

  private until = -Infinity;
  /** The picture fades over into another: the plates are that one's when most of it is there. */
  leapt(): void {
    this.until = this.now() + OVER_MS * 0.55;
  }
  /** A picture has been drawn. */
  looked(): void {
    const now = this.now();
    if (this.later !== null) return;
    const wait = Math.max(this.last + TELL_MS, this.until) - now;
    if (wait > 0) {
      this.later = setTimeout(() => ((this.later = null), this.looked()), wait);
      return;
    }
    const list = this.beacons();
    const key = JSON.stringify(list);
    if (key === this.told) return;
    this.told = key;
    this.last = now;
    const cut = this.until > -Infinity;
    this.until = -Infinity;
    this.post({ t: 'beacons', list, ...(cut ? { cut } : {}) });
  }
  beacons(): Beacon[] {
    const { map, view } = this.core;
    const where = this.core.where ?? map;
    const s = this.scene();
    const outside = this.outside?.();
    if (!map || !where || !s || !outside) return [];
    const out: Beacon[] = [];
    const add = (id: number, name: string, room: number | null, color: number): void => {
      if (!this.known(room)) return;
      const z = where.z[room]!;
      // (Not on the map that is drawn: no way there on it.)
      if (z === AWAY) {
        const on = this.elsewhere(room);
        if (on) out.push({ id, name, color, u: 0, v: 0, up: 0, place: this.mover.hides(room) ? '' : map.names[room]!, on });
        return;
      }
      const d = outside(where.x[room]!, where.y[room]!, z);
      if (!d) return;
      const l = Math.hypot(d.u, d.v);
      const by = (v: number): number => (l > 1e-6 ? Math.round((v / l) * 1000) / 1000 : 0);
      out.push({ id, name, color, u: by(d.u), v: l > 1e-6 ? by(d.v) : -1, up: Math.sign(z - view.layer), place: this.mover.hides(room) ? '' : map.names[room]! });
    };
    // (Animals and hirelings are only known while they are in the player's own room.)
    for (const m of s.members) if (!m.npc) add(m.id, m.text, m.room, m.color);
    add(YOU, 'You', s.room, s.color);
    return out;
  }
}
