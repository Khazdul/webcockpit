// What the Map pane's search, route and own notes do in the map's thread
// (the app: native/core/map.ts): beside the map's worker, over its scene and its view. It
// shows a room that is pointed at and goes back, keeps the way to a room
// up to date as the player walks, and finds the noted rooms again.
//
// The route, the pins and the pointed room are data in the scene
// (scene.ts), so every renderer can draw them.

import type { SceneFound, SceneRoute, SceneSpot } from './scene';
import { OVER_MS, type Rect, type View, centreOn, fitRooms, pxPerRoom } from './view';
import { Company, type FromCompany, type Outside, type ToCompany } from './company';
import { type BoxFor, type FromBox, type RoomInfo, type ToBox, type Under, type WayThere, roomInfo } from './room-info';
import type { MapWorkerCore } from './worker/core';
import { type Found, type Hit, type Query, type Way, findRooms, oneLetter, wayFrom, wayTo } from './find';
import { type OwnNote, findRoom, pinOf, roomKey } from './own-notes';

/** What the pane asks (the app: native/core/views/map-finder.ts). */
export type ToGuide =
  | { t: 'seek'; n: number; query: Query }
  /** Shows a room in the middle of `free` (CSS px; `still`: only marks it where it is, the view stays; `near`: as near as the view is now); null: back to all that was found, or (`home`) to where the view was. */
  | { t: 'spot'; room: number | null; free?: Rect; still?: boolean; near?: boolean; home?: boolean }
  /** Draws the view out in `free`, till it holds the nearest of what was found. */
  | { t: 'wide'; free?: Rect }
  /** What was found is no longer lit. (Not `unmark`: that is a script's mark, protocol.ts.) */
  | { t: 'unseek' }
  /** The rooms the player has marked, all of them. */
  | { t: 'marks'; rooms: readonly number[] }
  /** The way to a room from here on; null: no more. `look`: the whole of it is shown for a moment, in `free`. */
  | { t: 'way'; to: number | null; look?: boolean; free?: Rect }
  /** Back to the player's room, as near and turned as it is. */
  | { t: 'home' }
  /** Follows one of the group instead (company.ts); null: the player again. */
  | ToCompany
  | { t: 'own'; notes: readonly OwnNote[]; drawn: boolean }
  /** The box of a room (room-info.ts). */
  | ToBox
  /** The player wants nothing to move (`prefers-reduced-motion`): the view is there at once. */
  | { t: 'calm'; on: boolean };

/** The messages that are the guide's and not the map's worker's: a key each, so that a new one cannot be forgotten. */
const GUIDES: Readonly<Record<ToGuide['t'], true>> = { seek: true, spot: true, wide: true, unseek: true, marks: true, way: true, home: true, company: true, own: true, box: true, boxFree: true, unbox: true, calm: true };
export const isForGuide = (m: { t: string }): m is ToGuide => Object.hasOwn(GUIDES, m.t);

export type FromGuide =
  | FromCompany
  | { t: 'sought'; n: number; hits: Hit[]; total: number; rooms: readonly number[]; here: number | null; by: Found['by'] }
  /** Another map has come: the marks are gone. */
  | { t: 'unmarked' }
  /** The way as it is now; `done`: the player has come there; `none`: there is no way (any more). */
  | { t: 'way'; way: Way | null; done?: boolean; none?: boolean }
  /** The view stands elsewhere than at the player, or no longer. */
  | { t: 'away'; on: boolean }
  | { t: 'owned'; rooms: [number, number][] }
  | FromBox;

/** How the map in 3D is looked at (native/core/map3d/styled.ts); on the flat one it is worked out here. */
export interface Lens {
  /** The square of the room at (x, y, z) in the picture, CSS px. */
  rect(x: number, y: number, z: number): Rect;
  /** `v` with its place at (px, py) of the picture, not in the middle. */
  seen(v: View, px: number, py: number): View;
  /** Which way a room outside the picture is. */
  outside: Outside;
  /** All these rooms in a picture of w x h. */
  fit(v: View, you: { x: number; y: number; z: number }, targets: readonly { x: number; y: number; z: number }[], w: number, h: number): View;
}

/** The view goes to another place so slowly: a little way, and the longest that it goes over the land: to what is in the picture (`GLIDE_FAR` of its sides). Further off it fades over. */
const GLIDE_MS = [600, 900] as const;
const GLIDE_FAR = 0.55;
/** The camera of the map in 3D comes so much after. */
const LAG_MS = 130;
const FRAME_MS = 15;
/** The whole way is shown so long, once the view is there. */
const LOOK_MS = 1500;
const LIGHT_MS = 1100;
/** A room pointed at is seen for what it is from this zoom on. */
const SPOT_ZOOM = 0.55;
/** So many marks at the most: a word that half the map has says nothing. */
const MARKS = 3000;
/** The view is drawn out to hold so many, while a room is still so many px. */
const HOLD = 12;
const HOLD_PX = 5;
/** The player is not followed any more when so much of the picture from its middle. */
const AWAY = 0.25;

/** One who is followed has not walked, but is somewhere else, when it is so many rooms off. */
const STEP = 7;

/** Gently off, gently there. */
const ease = (t: number): number => t * t * (3 - 2 * t);

export class MapGuide {
  private size = { w: 0, h: 0 };
  private notes: readonly OwnNote[] = [];
  private drawn = true;
  private readonly own = new Map<number, OwnNote>();
  private way: Way | null = null;
  /** Where the view was before a room was pointed at or the way looked at. */
  private home: View | null = null;
  private spot: SceneSpot | null = null;
  /** Every room of the last search, till it is taken away; how it is looked at. */
  private found: SceneFound | null = null;
  /** What the player has marked: it stays when the search is closed. */
  private kept: readonly number[] = [];
  /** What was found without the marked ones. */
  private lit: SceneFound | null = null;
  private wide: View | null = null;
  private light: number | null = null;
  private moves: { from: View; to: View; t0: number; ms: number } | null = null;
  private lit0 = 0;
  private moved = -Infinity;
  private running = false;
  private calm = false;
  private back: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly core: MapWorkerCore, private readonly post: (m: FromGuide) => void, private readonly now: () => number) {
    this.company = new Company(core, post, now, { visit: (r) => this.visit(r), track: (r) => this.track(r), home: () => this.goBack(), hides: (r) => this.hides(r) });
  }

  handle(m: ToGuide): void {
    const { map } = this.core;
    switch (m.t) {
      case 'seek': {
        if (!map) return this.post({ t: 'sought', n: m.n, hits: [], total: 0, rooms: [], here: null, by: null });
        const { rooms, weak, ...f } = findRooms(map, m.query, this.core.tracker.current.room, this.own);
        const most = rooms.slice(0, MARKS);
        this.post({ t: 'sought', n: m.n, ...f, rooms: most });
        // (One letter is the beginning of a word.)
        return this.mark(oneLetter(m.query.text) ? null : { rooms: most, weak: weak || rooms.length });
      }
      case 'wide':
        return this.widen(m.free);
      case 'unseek':
        return this.mark(null);
      case 'marks':
        this.kept = m.rooms;
        this.sift();
        return this.show();
      case 'spot':
        if (m.home) this.wide = null;
        return this.point(m.room, m.free, m.still, m.near);
      case 'home':
        return this.goBack();
      case 'company':
        return this.company.choose(m.id);
      case 'way':
        return this.lead(m.to, !!m.look, m.free);
      case 'own':
        this.notes = m.notes;
        this.drawn = m.drawn;
        return this.place();
      case 'box':
        return this.openBox(m.n, m.at);
      case 'boxFree':
        return this.makeRoom(m.free);
      case 'unbox':
        return this.unbox();
      case 'calm':
        this.calm = m.on;
        return;
      default:
    }
  }

  get sides(): [number, number] {
    return [this.size.w, this.size.h];
  }
  /** What the map's worker is told, before it takes it. */
  told(m: { t: string; width?: number; height?: number; dx?: number; dy?: number }): void {
    if (m.t === 'init') this.awayWas = false;
    if (m.t === 'init' || m.t === 'resize') this.size = { w: m.width!, h: m.height! };
    // The player's own hand on the view: it stays where they put it.
    if (m.t === 'pan' || m.t === 'zoom' || m.t === 'zoomTo') {
      if (m.t === 'pan') this.company.pulled(m.dx!, m.dy!);
      // (On its way to one who is followed: near or far, the map still goes there.)
      else if (this.company.on && this.moves) this.core.view = this.moves.to;
      this.home = this.wide = null;
      this.moves = null;
      this.stay();
    }
  }
  /** What the map's worker says, as it says it. */
  said(m: { t: string; room?: number | null }): void {
    if (m.t === 'loaded') {
      this.company.end();
      if (this.boxed) this.post({ t: 'boxAt', rect: null });
      this.unbox();
      this.home = this.wide = this.spot = this.moves = null;
      if (this.found || this.kept.length) this.post({ t: 'unmarked' });
      this.found = this.lit = null;
      this.kept = [];
      if (this.way) this.post({ t: 'way', way: (this.way = null) });
      this.place();
    } else if (m.t === 'status') this.walked(m.room ?? null);
  }

  // --------------------------------------------------------------- the view

  private point(room: number | null, free?: Rect, still = false, near = false): void {
    const { map } = this.core;
    this.stay();
    if (room === null || !map || !(room >= 0 && room < map.roomCount)) {
      if (!this.spot && !this.home) return;
      this.spot = null;
      if (still) return this.show();
      if (this.wide) this.glide(this.wide);
      else this.goHome();
      return this.show();
    }
    const same = this.spot?.room === room;
    if (same && still) return;
    if (still) {
      this.spot = { room, grown: 1 };
      return this.show();
    }
    this.home ??= this.core.view;
    this.spot = { room, grown: same ? this.spot!.grown : 0 };
    const v = { ...this.core.view, zoom: near ? (this.moves?.to ?? this.core.view).zoom : Math.max(SPOT_ZOOM, this.home.zoom) };
    this.glide(this.seenIn(centreOn(v, map.x[room]!, map.y[room]!, map.z[room]!), free));
    this.show();
  }
  /** `v` with what is in its middle in the middle of `free`. */
  private seenIn(v: View, free?: Rect): View {
    if (!free || free.w < 20 || free.h < 20) return v;
    const lens = this.lens();
    if (lens) return lens.seen(v, free.x + free.w / 2, free.y + free.h / 2);
    const s = pxPerRoom(v.zoom, v.layer);
    return { ...v, x: v.x - (free.x + free.w / 2 - this.size.w / 2) / s, y: v.y + (free.y + free.h / 2 - this.size.h / 2) / s };
  }
  private mark(f: SceneFound | null): void {
    const { found } = this;
    const now = f?.rooms.length ? f : null;
    // (Asked again from another room: the same ones in another order.)
    if (!now && !found) return;
    this.found = now;
    this.sift();
    if (!now) this.wide = null;
    this.show();
  }
  /** A marked room is not lit as one that was found too. */
  private sift(): void {
    const { found, kept } = this;
    if (!found || !kept.length) return void (this.lit = found);
    const on = new Set(kept);
    const rooms = found.rooms.filter((r) => !on.has(r));
    this.lit = { rooms, weak: found.rooms.slice(0, found.weak).filter((r) => !on.has(r)).length };
  }
  /** All of the nearest and the player's own room, as far out as one still sees what the land is. */
  private widen(free?: Rect): void {
    const { map, tracker } = this.core;
    const { found } = this;
    const here = tracker.current.room;
    if (!map || !found || here === null || this.spot) return;
    const at = (r: number) => ({ x: map.x[r]!, y: map.y[r]!, z: map.z[r]! });
    const box = free && free.w >= 60 && free.h >= 60 ? free : { x: 0, y: 0, ...this.size };
    const you = at(here);
    const from = { ...(this.home ?? this.core.view), layer: you.z };
    const near = found.rooms.slice(0, Math.min(HOLD, found.weak)).map(at);
    for (let n = near.length; n > 0; n--) {
      const v = this.fit(from, you, near.slice(0, n), box.w, box.h);
      const held = [you, ...near.slice(0, n)].every((p) => Math.abs(p.x - v.x) * pxPerRoom(v.zoom, 0) < box.w / 2 && Math.abs(p.y - v.y) * pxPerRoom(v.zoom, 0) < box.h / 2);
      // (The nearest far away: that one alone, and an arrow at the edge says where the player is.)
      if (n > 1 && (!held || pxPerRoom(v.zoom, 0) < HOLD_PX)) continue;
      this.home ??= this.core.view;
      this.wide = this.seenIn({ ...v, layer: you.z }, box);
      this.glide(this.wide);
      return;
    }
  }
  private fit(...[v, you, all, w, h]: Parameters<Lens['fit']>): View {
    return this.lens()?.fit(v, you, all, w, h) ?? fitRooms(v, you, all, w, h, Math.min(30, 0.14 * Math.min(w, h)));
  }
  private goBack(): void {
    this.company.end();
    const { map, tracker, view } = this.core;
    const { room } = tracker.current;
    if (!map || room === null || !(room >= 0 && room < map.roomCount)) return;
    this.stay();
    this.home = this.wide = this.spot = null;
    this.glide(centreOn(view, map.x[room]!, map.y[room]!, map.z[room]!));
    this.show();
  }
  // -------------------------------------------------------- the box of a room

  /** Whose box is open; on which floor the view was then; where the room was told to be last. */
  private boxed: { room: number; layer: number; at: string; near: boolean; from: number | null } | null = null;
  /** The view has given way to it. */
  private gave = false;
  /** It is on its way there. */
  private giving = false;
  private openBox(n: number, at: BoxFor): void {
    const { map, view, tracker } = this.core;
    const { w, h } = this.size;
    const under: Under | null = at === 'here' ? (tracker.current.room === null ? null : { room: tracker.current.room }) : 'room' in at ? at : this.under(at.x, at.y, w, h);
    if (!map || !under || !(under.room >= 0 && under.room < map.roomCount)) {
      this.unbox();
      return this.post({ t: 'box', n, info: null, rect: { x: 0, y: 0, w: 0, h: 0 }, moving: false });
    }
    const { room } = under;
    // (Of a room that was found, seen from so far that a room is a dot: nearer.)
    const near = at !== 'here' && 'room' in at && view.zoom < SPOT_ZOOM;
    this.boxed = { room, layer: view.layer, at: '', near, from: tracker.current.room };
    this.lights(room);
    this.post({ t: 'box', n, info: this.info(under), ...this.youBeside(room), rect: this.rectOf(room), moving: near || !this.inPicture(this.rectOf(room)) || ((at === 'here' || 'room' in at) && (this.onItsWay || map.z[room] !== view.layer)) });
  }
  /** Where the token that the view goes with is (the player's, or of one who is followed), when it is in the picture and not in the box's own room. */
  private youBeside(room: number): { you?: Rect } {
    const { map, tracker, view } = this.core;
    const here = this.company.room ?? tracker.current.room;
    if (here === null || here === room || !(here >= 0 && here < map!.roomCount) || map!.z[here] !== view.layer) return {};
    const you = this.rectOf(here);
    return this.inPicture(you) ? { you } : {};
  }
  private wayThere(room: number): WayThere {
    const here = this.core.tracker.current.room;
    const way = here === null || this.hides(room) ? null : wayTo(this.core.map!, here, room);
    return { steps: way ? way.steps.length : null, dirs: way ? way.dirs : null, deadly: !!way?.deadly };
  }
  /** (The camera of the map in 3D comes a little after.) */
  private get onItsWay(): boolean {
    return this.moves !== null || (this.lens() !== null && this.now() - this.moved < 350);
  }
  private info(under: Under): RoomInfo {
    const { map, tracker } = this.core;
    const { room } = under;
    let server = 0;
    for (const [id, r] of tracker.learned) if (r === room) server = id;
    const key = roomKey(map!, room, server);
    // (A room nobody has seen says nothing: native/core/fog.)
    if (this.hides(room)) return { room, name: 'Not seen yet', area: '', key, hidden: true, desc: '', lay: [], exits: '', facts: [], steps: null, dirs: null, deadly: false };
    return { room, key, hidden: false, ...roomInfo(map!, room, under), ...this.wayThere(room) };
  }
  /** A room's square in the picture, CSS px. */
  private rectOf(room: number): Rect {
    const { map, view } = this.core;
    const { w, h } = this.size;
    const [x, y, z] = [map!.x[room]!, map!.y[room]!, map!.z[room]!];
    const s = pxPerRoom(view.zoom, view.layer);
    return this.lens()?.rect(x, y, z) ?? { x: w / 2 + (x - view.x) * s, y: h / 2 - (y + 1 - view.y) * s, w: s, h: s };
  }
  private inPicture(r: Rect): boolean {
    const [x, y] = [r.x + r.w / 2, r.y + r.h / 2];
    return x >= 0 && y >= 0 && x < this.size.w && y < this.size.h;
  }
  private unbox(): void {
    if (!this.boxed) return;
    this.boxed = null;
    this.lights(null);
    // (Not while the way there is looked at: that comes home by itself.)
    if (this.gave && !this.spot && this.back === null) this.goHome();
    this.gave = this.giving = false;
  }
  private makeRoom(free: Rect): void {
    const { map } = this.core;
    const b = this.boxed;
    if (!map || !b) return;
    this.stay();
    this.home ??= this.core.view;
    this.gave = true;
    this.giving = true;
    b.layer = map.z[b.room]!;
    const v = this.moves?.to ?? this.core.view;
    this.glide(this.seenIn(centreOn(b.near ? { ...v, zoom: Math.max(SPOT_ZOOM, v.zoom) } : v, map.x[b.room]!, map.y[b.room]!, map.z[b.room]!), free));
  }
  /** The box goes where its room goes. */
  private boxMoves(): void {
    const b = this.boxed;
    if (!this.moves) this.giving = false;
    if (!b || this.giving) return;
    const r = this.core.view.layer === b.layer ? this.rectOf(b.room) : null;
    if (!r || !this.inPicture(r)) {
      // (On its way there the camera has not come yet.)
      if (this.lens() && this.gave && this.now() - this.moved < 700) return;
      this.unbox();
      return this.post({ t: 'boxAt', rect: null });
    }
    const at = [r.x, r.y, r.w, r.h].map((v) => Math.round(v * 2) / 2);
    const here = this.core.tracker.current.room;
    const walked = here !== b.from;
    if (at.join() === b.at && !walked) return;
    b.at = at.join();
    b.from = here;
    this.post({ t: 'boxAt', rect: { x: at[0]!, y: at[1]!, w: at[2]!, h: at[3]! }, ...this.youBeside(b.room), ...(walked ? { way: this.wayThere(b.room) } : {}) });
  }

  /** Whom the view follows instead of the player, and who is outside the picture. */
  readonly company: Company;
  /** To the room of one who is followed. */
  private visit(room: number): void {
    const { map, view } = this.core;
    if (!map) return;
    this.stay();
    this.home = this.wide = this.spot = null;
    this.glide(centreOn(view, map.x[room]!, map.y[room]!, map.z[room]!));
    this.show();
  }
  /** They have come to another room: as with the player's own, the view is there with them. Further off than a step it fades over. */
  private track(room: number): void {
    const { map } = this.core;
    if (!map) return;
    const at = (v: View): View => centreOn(v, map.x[room]!, map.y[room]!, map.z[room]!);
    // (While the player looks at something else it is theirs to come back to.)
    if (this.home) return void (this.home = at(this.home));
    if (this.moves) return void (this.moves.to = at(this.moves.to));
    const { view } = this.core;
    const to = at(view);
    if (Math.hypot(to.x - view.x, to.y - view.y) > STEP) return void this.glide(to);
    this.core.view = to;
    this.core.requestRender();
  }
  private awayWas = false;
  /** A picture has been drawn: is the player still about its middle? Not asked while the view is on a visit of its own. */
  looked(): void {
    this.company.looked();
    this.boxMoves();
    if (this.moves || this.back !== null) return;
    const on = this.away();
    if (on !== this.awayWas) this.post({ t: 'away', on: (this.awayWas = on) });
  }
  private away(): boolean {
    const { map, tracker, view } = this.core;
    const { room } = tracker.current;
    const { w, h } = this.size;
    if (!map || room === null || !(room >= 0 && room < map.roomCount) || !w || !h) return false;
    const [x, y, z] = [map.x[room]!, map.y[room]!, map.z[room]!];
    const s = pxPerRoom(view.zoom, view.layer);
    const r = this.lens()?.rect(x, y, z) ?? { x: w / 2 + (x - view.x) * s, y: h / 2 - (y + 1 - view.y) * s, w: s, h: s };
    return Math.abs(r.x + r.w / 2 - w / 2) > AWAY * w || Math.abs(r.y + r.h / 2 - h / 2) > AWAY * h || view.layer !== z;
  }
  private goHome(): void {
    const { home } = this;
    this.home = this.wide = null;
    if (home) this.glide(home);
  }
  private stay(): void {
    if (this.back !== null) clearTimeout(this.back);
    this.back = null;
  }
  /** Gives how long it takes, ms. Never a flight over the land: that makes one giddy. */
  private glide(to: View): number {
    const from = this.core.view;
    const s = Math.sqrt(pxPerRoom(to.zoom, to.layer) * pxPerRoom(from.zoom, to.layer));
    const d = (Math.max(Math.abs(from.x - to.x) / this.size.w, Math.abs(from.y - to.y) / this.size.h) * s) / GLIDE_FAR;
    const near = d <= 1 && from.layer === to.layer;
    if (!near && !this.calm) this.over(from);
    // (What is there already only has its room lit.)
    const ms = this.calm ? 0 : near ? GLIDE_MS[0] + (GLIDE_MS[1] - GLIDE_MS[0]) * d - (this.lens() ? LAG_MS : 0) : 0;
    this.moves = { from, to, t0: this.now(), ms };
    this.run();
    return near ? ms : OVER_MS;
  }

  private run(): void {
    if (this.running) return;
    this.running = true;
    this.step();
  }
  private readonly step = (): void => {
    const now = this.now();
    let more = false;
    const m = this.moves;
    if (m) {
      const t = m.ms ? Math.min(1, (now - m.t0) / m.ms) : 1;
      const k = ease(t);
      const mid = (a: number, b: number): number => a + (b - a) * k;
      this.core.view = { x: mid(m.from.x, m.to.x), y: mid(m.from.y, m.to.y), zoom: m.from.zoom * (m.to.zoom / m.from.zoom) ** k, layer: m.to.layer };
      if (this.spot) this.spot = { ...this.spot, grown: Math.max(k, this.spot.grown) };
      this.moved = now;
      if (t >= 1) this.moves = null;
      else more = true;
    } else if (this.spot && this.spot.grown < 1) this.spot = { ...this.spot, grown: 1 };
    if (this.light !== null) {
      const t = (now - this.lit0) / LIGHT_MS;
      this.light = t >= 1 ? null : t;
      more ||= t < 1;
    }
    this.show();
    if (more) setTimeout(this.step, FRAME_MS);
    else this.running = false;
  };

  /** The scene's own parts. */
  private show(): void {
    const { way, spot, light, own, lit, kept } = this;
    const route: SceneRoute | null = way && way.rooms.length > 1 ? { rooms: way.rooms, ...(light === null ? {} : { light }) } : null;
    const pins = !this.drawn ? [] : [...own].map(([room, n]) => pinOf(n, room));
    this.core.setOver(route || spot || lit || kept.length || pins.length ? { ...(route ? { route } : {}), ...(lit ? { found: lit } : {}), ...(kept.length ? { kept } : {}), ...(pins.length ? { pins } : {}), ...(spot ? { spot } : {}) } : null);
  }

  // ---------------------------------------------------------------- the way

  private lead(to: number | null, look: boolean, free?: Rect): void {
    const { map, tracker } = this.core;
    this.stay();
    this.spot = null;
    const here = tracker.current.room;
    this.way = map && to !== null && here !== null ? wayTo(map, here, to) : null;
    if (to !== null && this.way && this.way.rooms.length === 1) {
      this.post({ t: 'way', way: this.way, done: true });
      this.way = null;
      this.goHome();
    } else {
      this.post({ t: 'way', way: this.way, ...(to !== null && !this.way ? { none: true } : {}) });
      if (!this.way || !look || !map) this.goHome();
      else {
        // All of it for a moment, while its light runs along it.
        this.light = 0;
        this.lit0 = this.now();
        const at = (r: number) => ({ x: map.x[r]!, y: map.y[r]!, z: map.z[r]! });
        this.home ??= this.core.view;
        const box = free && free.w >= 60 && free.h >= 60 ? free : { x: 0, y: 0, ...this.size };
        this.wide = null;
        const v = this.fit({ ...this.home, layer: at(here!).z }, at(here!), this.way.rooms.map(at), box.w, box.h);
        const ms = this.glide(this.seenIn({ ...v, layer: at(here!).z }, box));
        this.back = setTimeout(() => {
          this.back = null;
          this.goHome();
        }, ms + LOOK_MS);
      }
    }
    this.show();
  }
  /** The player is in `room` now. The worker has moved the view there itself. */
  private walked(room: number | null): void {
    // (Told again when only how it was found has changed.)
    if (room === this.at) return;
    this.at = room;
    const { map } = this.core;
    const led = this.company.walked();
    // (On its way back `home` is gone already, and the glide would end where they were.)
    const back = this.home ?? this.moves?.to;
    if (back && !led) {
      // They walk: the map is theirs again, as near as it was.
      if (map && room !== null) this.core.view = centreOn({ ...this.core.view, zoom: back.zoom }, map.x[room]!, map.y[room]!, map.z[room]!);
      this.home = this.wide = this.moves = this.spot = null;
      this.stay();
      this.show();
    }
    const { way } = this;
    if (!way || !map || room === null) return;
    const now = wayFrom(map, way, room);
    if (now === way) return;
    this.way = now;
    if (now?.rooms.length === 1) {
      this.way = null;
      this.post({ t: 'way', way: now, done: true });
    } else this.post({ t: 'way', way: now, ...(now ? {} : { none: true }) });
    this.show();
  }
  private at: number | null = null;

  // -------------------------------------------------------------- the notes

  private place(): void {
    const { map, tracker } = this.core;
    this.own.clear();
    const rooms: [number, number][] = [];
    if (map) {
      for (const n of this.notes) {
        const r = findRoom(map, n, tracker.learned);
        if (r === null || this.own.has(r)) continue;
        this.own.set(r, n);
        rooms.push([n.id, r]);
      }
    }
    this.post({ t: 'owned', rooms });
    this.show();
  }

  /** Set by who has the map's thread (native/core/map.ts, worker/guided.ts), as the next ones: the hit test of the renderer that draws (flat: hover.ts `roomAt`). */
  under: (x: number, y: number, w: number, h: number) => Under | null = () => null;
  /** That room is lit (null: none is); in the app its ground, with its connections and all its signs. */
  lights: (room: number | null) => void = () => {};
  /** The next picture fades over from the one of `view` (the app: native/core/map3d/styled.ts `leap`). */
  over: (view: View) => void = () => {};
  /** Set by native/core/map.ts: a room in the fog. */
  hides: (room: number) => boolean = () => false;
  /** Set by native/core/map.ts: the map in 3D's, while it is that that is drawn. */
  lens: () => Lens | null = () => null;
}
