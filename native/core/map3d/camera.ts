// The camera of the map in 3D. The map's worker owns the view (src/map/view.ts:
// place, zoom, layer), as for the flat map; this turns it into a picture from
// aside, gliding after it, and knows the way back from a point of the picture
// to a place on the ground. Pure.
//
// Zoom means what it means on the flat map: at the place looked at, a room is
// pxPerRoom(zoom) CSS px wide. North is up until the player turns it.

import { type View, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP, fitRooms, pxPerRoom } from '../../../src/map/view';

/** The angle of view, top to bottom. */
const FOV = (28 * Math.PI) / 180;
/** Of a map to play by (`Camera.steep`): nearly without perspective, and steeper, so that a row of rooms is a straight row. */
const STEEPER = { fov: (10 * Math.PI) / 180, near: (60 * Math.PI) / 180 };
const DEG = Math.PI / 180;
/** How far it looks down from the horizon, near and with all of Middle-earth in view. */
const PITCH_NEAR = 50 * DEG;
const PITCH_FAR = 58 * DEG;
export const PITCH_MIN = 24 * DEG;
export const PITCH_MAX = 90 * DEG;
const DOWN = Math.PI / 2;
/** From straight above every look has a lens nearly without perspective: rooms of one size, in straight rows whatever their height. */
const TOP_FOV = 10 * DEG;
/** So far must the hand go up or down, CSS px, before a map seen from straight above leans: a turn is never quite level. */
const LEAN = 12;
/** (In the slant the player's own tilt is one worth coming back to only so far from straight down.) */
const STEEP = 80 * DEG;
/** Seconds it takes to come (nearly) there: a step, the wheel, a turn back to north. */
const GLIDE = 0.18;
/** One's icon may be so far from the middle, as a share of the picture's shorter side. */
const AHEAD = 0.3;
const WHEEL = 0.09;
const TURN = 0.16;
/** Further than this many widths of the picture away it is a jump, not a glide. */
const JUMP = 1.5;

/** How the map is turned: the compass's degree that is up (0 north, 90 east), and whether it is seen from straight above. */
export interface Facing {
  heading: number;
  top: boolean;
}
export const degrees = (heading: number): number => ((Math.round(heading) % 360) + 360) % 360;

export type Mat4 = Float32Array;

/** How long a glide takes while one room comes after another: a little longer than they are apart, so that the pace is even and does not pulse with every room. (They come unevenly over the net: the mean of the last few.) One for the view and all who walk: what goes by another curve trembles against the land. */
export class Gait {
  private since = Infinity;
  private apart = 0;
  /** `room`: another one now. Gives the time for a glide. */
  step(room: boolean, dt: number): number {
    this.since += dt;
    if (room) {
      this.apart = this.since < 1 ? (this.apart ? this.apart + (this.since - this.apart) / 4 : this.since) : 0;
      this.since = 0;
    } else if (this.since > 1) this.apart = 0;
    return Math.max(GLIDE, Math.min(0.45, this.apart * 1.1));
  }
}

/** A spring without swing: follows `to`, keeping its speed when `to` moves on. */
export class Spring {
  v = 0;
  constructor(public at: number) {}
  step(to: number, time: number, dt: number): void {
    const o = 2 / time;
    const x = o * dt;
    const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const d = this.at - to;
    const t = (this.v + o * d) * dt;
    this.v = (this.v - o * t) * e;
    this.at = to + (d + t) * e;
  }
  set(to: number): void {
    this.at = to;
    this.v = 0;
  }
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class Camera {
  /** The picture's size in CSS px, and device px to one. */
  w = 1;
  h = 1;
  dpr = 1;
  private readonly sx = new Spring(0);
  private readonly sy = new Spring(0);
  private readonly sz = new Spring(0);
  /** log2 of the zoom. */
  private readonly szoom = new Spring(0);
  private readonly syaw = new Spring(0);
  private readonly stilt = new Spring(0);
  private readonly to = { x: 0, y: 0, zoom: 1 };
  /** Turned from north, and tilted from the usual, as the player has it. */
  private yawTo = 0;
  private tiltTo = 0;
  /** Straight down, a mode of its own: at every zoom, whatever the slant is. And how much of the way there it is, 0..1. */
  private topTo = false;
  private readonly stop = new Spring(0);
  private lean = 0;
  private fresh = true;
  private readonly gait = new Gait();
  /** View and projection in one (column by column), and where the eye is. */
  readonly matrix: Mat4 = new Float32Array(16);
  readonly eye = { x: 0, y: 0, z: 0 };
  /** Unit vectors of the picture in the world: to the right, up, and into it. */
  readonly right: [number, number, number] = [1, 0, 0];
  readonly up: [number, number, number] = [0, 1, 0];
  readonly ahead: [number, number, number] = [0, 0, -1];
  /** From the eye to the place looked at, in rooms; the nearest and farthest that is drawn. */
  distance = 1;
  near = 0.1;
  far = 100;

  /** The heights as drawn: so many times the ground's (`Style.lift`). */
  get lift(): number {
    return this.lifted;
  }
  /** (The place looked at goes up and down with the land, and stays where it is in the picture.) */
  set lift(times: number) {
    if (this.lifted > 0) this.sz.at *= times / this.lifted;
    this.lifted = times;
  }
  private lifted = 1;
  private pitchFar = PITCH_FAR;
  private steeper = false;
  private fov = FOV;
  private tan = Math.tan(FOV / 2);
  /** The slant is STEEPER's. */
  get steep(): boolean {
    return this.steeper;
  }
  set steep(on: boolean) {
    if (on === this.steeper) return;
    this.steeper = on;
    this.lens();
  }
  private lens(): void {
    const slant = this.steeper ? STEEPER.fov : FOV;
    this.fov = slant + (TOP_FOV - slant) * this.above;
    this.tan = Math.tan(this.fov / 2);
  }
  /** How much of the way to the top view it is: 1 there, 0 in the slant. */
  get above(): number {
    return Math.min(1, Math.max(0, this.stop.at));
  }
  constructor(private ground: (x: number, y: number) => number = () => 0, private top = 0) {}
  setGround(ground: (x: number, y: number) => number, top: number, tilt?: number): void {
    this.pitchFar = tilt === undefined ? PITCH_FAR : tilt * DEG;
    this.ground = ground;
    this.top = top;
    this.fresh = true;
  }
  resize(w: number, h: number, dpr: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.dpr = dpr;
  }

  // ------------------------------------------------------------- what it is now

  get x(): number {
    return this.sx.at;
  }
  get y(): number {
    return this.sy.at;
  }
  /** The height it looks at. */
  get z(): number {
    return this.sz.at;
  }
  get zoom(): number {
    return 2 ** this.szoom.at;
  }
  /** CSS px a room, at the place looked at. */
  get scale(): number {
    return pxPerRoom(this.zoom, 0);
  }
  get yaw(): number {
    return this.syaw.at;
  }
  get pitch(): number {
    return this.pitchAt(this.szoom.at, this.stilt.at);
  }
  /** Not as it was from the start. */
  get turned(): boolean {
    return Math.abs(Math.sin(this.yawTo / 2)) > 0.005 || Math.abs(this.tiltTo) > 0.01 || this.topTo;
  }
  /** The hand has tilted it from the usual. */
  get leans(): boolean {
    return Math.abs(this.tiltTo) > 0.01;
  }
  /** Where it is on its way to, or stands. */
  get facing(): Facing {
    return { heading: degrees(-this.yawTo / DEG), top: this.topTo };
  }

  private pitchAt(zoom: number, tilt: number): number {
    const slant = this.slantAt(zoom, tilt);
    return slant + (DOWN - slant) * this.above;
  }
  private slantAt(zoom: number, tilt: number): number {
    const far = Math.min(1, Math.max(0, (-0.6 - zoom) / 3.2));
    const near = this.steeper ? STEEPER.near : PITCH_NEAR;
    return Math.min(PITCH_MAX, Math.max(PITCH_MIN, near + ((this.steeper ? Math.max(near, this.pitchFar) : this.pitchFar) - near) * far + tilt));
  }

  // ------------------------------------------------------------------ the hand

  /** The hand turns it: CSS px right and down. */
  turn(dx: number, dy: number): void {
    this.yawTo -= dx * 0.0065;
    this.syaw.set(this.yawTo);
    const base = this.slantAt(this.szoom.at, 0);
    if (this.topTo) {
      // (Seen from straight above it can only be raised, and a hand that turns it does not mean to.)
      this.lean = Math.max(0, this.lean - dy - Math.abs(dx) * 0.6);
      if (this.lean < LEAN) return;
      // It leans from where it is now.
      this.tiltTo = this.pitch - base;
      this.topTo = false;
      this.stop.set(0);
      this.lens();
    }
    this.tiltTo = Math.min(PITCH_MAX - base, Math.max(PITCH_MIN - base, this.tiltTo + dy * 0.005));
    this.stilt.set(this.tiltTo);
  }
  /** Turned so, gliding, the short way round. `usual`: with the slant it has from the start. */
  face(to: Readonly<Facing>, usual = false): void {
    const round = 2 * Math.PI;
    // (The hand may have left it a part of a degree beside: then it stands.)
    if (degrees(to.heading) !== this.facing.heading || to.heading % 90 === 0) {
      this.yawTo = to.heading === 0 ? 0 : (to.heading > 180 ? 360 - to.heading : -to.heading) * DEG;
      this.syaw.at -= round * Math.round((this.syaw.at - this.yawTo) / round);
    }
    if (usual || (this.topTo && !to.top && this.slantAt(this.szoom.at, this.tiltTo) > STEEP)) this.tiltTo = 0;
    if (to.top !== this.topTo) this.lean = 0;
    this.topTo = to.top;
  }
  /** Drag by (dx, dy) CSS px: the ground follows the hand at once. */
  pan(v: View, dx: number, dy: number): View {
    const s = this.scale;
    const c = Math.cos(this.yaw);
    const n = Math.sin(this.yaw);
    const a = -dx / s;
    const b = dy / (s * Math.sin(this.pitch));
    const x = a * c - b * n;
    const y = a * n + b * c;
    this.sx.set(this.sx.at + x);
    this.sy.set(this.sy.at + y);
    this.to.x += x;
    this.to.y += y;
    return { ...v, x: v.x + x, y: v.y + y };
  }
  /** The wheel: what is under (px, py) stays there. */
  zoomAt(v: View, steps: number, px: number, py: number): View {
    const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom * ZOOM_STEP ** steps));
    if (zoom === v.zoom) return v;
    const a = this.off(v.zoom, px, py);
    const b = this.off(zoom, px, py);
    return { ...v, zoom, x: v.x + a[0] - b[0], y: v.y + a[1] - b[1] };
  }
  /** How far from the place looked at (px, py) is, on a level `up` above it, with perspective. */
  private off(zoom: number, px: number, py: number, up = 0): [number, number] {
    const p = this.pitchAt(Math.log2(zoom), this.stilt.at);
    const s = pxPerRoom(zoom, 0);
    const d = this.h / 2 / this.tan / s;
    const u = (px - this.w / 2) / s;
    const q = (this.h / 2 - py) / s;
    // (So many eye distances along the ray, for each part of its slope.)
    const t = (d * Math.sin(p) - up) / Math.max(0.2, d * Math.sin(p) - q * Math.cos(p));
    const right = u * t;
    const on = d * Math.cos(p) * (t - 1) + q * Math.sin(p) * t;
    const [c, n] = [Math.cos(this.yaw), Math.sin(this.yaw)];
    return [right * c - on * n, right * n + on * c];
  }
  /** The view, as near as `v`, that has the place (x, y, z) at (px, py) of the picture. */
  aim(v: View, x: number, y: number, z: number, px: number, py: number, ground = this.ground): View {
    let at = { x, y };
    // (It looks at the ground where it is, which is not as high as the place: some steps.)
    for (let i = 0; i < 5; i++) {
      const o = this.off(v.zoom, px, py, z - this.lift * ground(at.x, at.y));
      at = { x: x - o[0], y: y - o[1] };
    }
    return { ...v, ...at };
  }
  /** src/map/view.ts `fitRooms`, with room for the slant. */
  /** `w`, `h`, `margin`: in a part of the picture that is so large. */
  fitRooms(v: View, player: { x: number; y: number; z: number } | null, targets: readonly { x: number; y: number; z: number }[], w = this.w, h = this.h, margin = 72): View {
    const [upright, aside] = [Math.abs(Math.sin(this.yawTo)) < 0.2, Math.abs(Math.cos(this.yawTo)) < 0.2];
    const small = Math.min(w, h);
    return fitRooms(v, player, targets, upright ? w : aside ? h : small, upright ? h : aside ? w : small, margin);
  }

  // ----------------------------------------------------------------- the frames

  /** On towards `v` for `dt` seconds; true: it is still on its way. `still`: there at once. */
  step(v: View, dt: number, still = false): boolean {
    const { to } = this;
    const top = this.topTo ? 1 : 0;
    const even = this.gait.step(v.x !== to.x || v.y !== to.y, dt);
    // (Quicker where the rooms are large in the picture: the icon is ahead of the view by up to two of them, and must not leave it.)
    const glide = even * Math.min(1, Math.max(0.25, (AHEAD * Math.min(this.w, this.h)) / (2 * pxPerRoom(v.zoom, 0))));
    [to.x, to.y, to.zoom] = [v.x, v.y, v.zoom];
    const zoom = Math.log2(v.zoom);
    const away = Math.hypot(v.x - this.sx.at, v.y - this.sy.at) * pxPerRoom(Math.min(v.zoom, this.zoom), 0);
    const jump = this.fresh || still || away > JUMP * Math.max(this.w, this.h);
    if (jump) {
      this.fresh = false;
      this.sx.set(v.x);
      this.sy.set(v.y);
      this.szoom.set(zoom);
      this.sz.set(this.lift * this.ground(v.x, v.y));
      if (still) {
        this.syaw.set(this.yawTo);
        this.stilt.set(this.tiltTo);
        this.stop.set(top);
      }
    } else if (dt > 0) {
      const d = Math.min(0.1, dt);
      this.sx.step(v.x, glide, d);
      this.sy.step(v.y, glide, d);
      this.szoom.step(zoom, WHEEL, d);
      this.sz.step(this.lift * this.ground(v.x, v.y), glide * 2, d);
      this.syaw.step(this.yawTo, TURN, d);
      this.stilt.step(this.tiltTo, TURN, d);
      this.stop.step(top, TURN, d);
    }
    // Within a quarter of a pixel it stands.
    const s = this.scale * this.dpr * 4;
    const on = Math.max(Math.abs(v.x - this.sx.at), Math.abs(v.y - this.sy.at), Math.abs(this.lift * this.ground(v.x, v.y) - this.sz.at)) * s > 1
      || Math.abs(zoom - this.szoom.at) > 0.0008 || Math.abs(this.yawTo - this.syaw.at) > 0.0008 || Math.abs(this.tiltTo - this.stilt.at) > 0.0008 || Math.abs(top - this.stop.at) > 0.0008;
    if (!on && !jump) {
      this.sx.set(v.x);
      this.sy.set(v.y);
      this.szoom.set(zoom);
      this.syaw.set(this.yawTo);
      this.stilt.set(this.tiltTo);
      this.stop.set(top);
    }
    this.lens();
    this.look();
    return on;
  }

  private look(): void {
    const { right, up, ahead, eye, matrix: m } = this;
    const [cy, ny] = [Math.cos(this.yaw), Math.sin(this.yaw)];
    const [cp, np] = [Math.cos(this.pitch), Math.sin(this.pitch)];
    right[0] = cy;
    right[1] = ny;
    right[2] = 0;
    ahead[0] = -ny * cp;
    ahead[1] = cy * cp;
    ahead[2] = -np;
    up[0] = -ny * np;
    up[1] = cy * np;
    up[2] = cp;
    const d = (this.distance = this.h / 2 / this.tan / this.scale);
    eye.x = this.x - ahead[0] * d;
    eye.y = this.y - ahead[1] * d;
    eye.z = this.z - ahead[2] * d;
    // From the eye down to the ground under the picture's lower edge, less what may stand there; and to the upper edge.
    const low = this.pitch + this.fov / 2;
    const high = Math.max(0.09, this.pitch - this.fov / 2);
    const above = d * np;
    this.near = Math.max(0.05, Math.min(above / Math.sin(Math.min(low, Math.PI / 2)), above) * Math.cos(this.fov / 2) * 0.6 - this.lift * this.top - 2);
    if (this.near < d * 0.02) this.near = d * 0.02;
    this.far = Math.min(Math.max(1600, d * 1.3), ((above + 3) / Math.sin(high)) * 1.05 + 4);
    const f = 1 / this.tan;
    const a = this.w / this.h;
    const [n, g] = [this.near, this.far];
    const q = -(g + n) / (g - n);
    const o = (-2 * g * n) / (g - n);
    const dot = (v: readonly number[]): number => v[0]! * eye.x + v[1]! * eye.y + v[2]! * eye.z;
    const tr = -dot(right);
    const tu = -dot(up);
    const tb = dot(ahead);
    for (let i = 0; i < 3; i++) {
      m[i * 4] = (right[i]! * f) / a;
      m[i * 4 + 1] = up[i]! * f;
      m[i * 4 + 2] = -ahead[i]! * q;
      m[i * 4 + 3] = ahead[i]!;
    }
    m[12] = (tr * f) / a;
    m[13] = tu * f;
    m[14] = tb * q + o;
    m[15] = -tb;
  }

  // ------------------------------------------------------- between ground and picture

  /** Where a place is in the picture (CSS px) and how far away; null: behind the eye. */
  project(x: number, y: number, z: number): { x: number; y: number; d: number } | null {
    const m = this.matrix;
    const w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
    if (w <= this.near * 0.5) return null;
    return {
      x: ((m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w * 0.5 + 0.5) * this.w,
      y: (0.5 - ((m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w) * 0.5) * this.h,
      d: w,
    };
  }
  /** Which way out of the picture's middle (px right and down) a place is that is not in the picture (`up`: its height); null: it is. */
  outside(x: number, y: number, up: number): { u: number; v: number } | null {
    const p = this.project(x, y, this.lift * up);
    if (p && p.x >= 10 && p.y >= 10 && p.x <= this.w - 10 && p.y <= this.h - 10) return null;
    // (Also what is behind the eye: a line on the ground through the middle is one in the picture.)
    const [dx, dy] = [x - this.x, y - this.y];
    const [c, n] = [Math.cos(this.yaw), Math.sin(this.yaw)];
    return { u: dx * c + dy * n, v: (dx * n - dy * c) * Math.sin(this.pitch) };
  }
  /** CSS px a room at a distance (`project`'s `d`). */
  scaleAt(d: number): number {
    return (this.scale * this.distance) / d;
  }
  /** The way from the eye through (px, py). */
  ray(px: number, py: number): [number, number, number] {
    const u = ((px / this.w) * 2 - 1) * this.tan * (this.w / this.h);
    const v = (1 - (py / this.h) * 2) * this.tan;
    const o = [0, 1, 2].map((i) => this.ahead[i]! + this.right[i]! * u + this.up[i]! * v);
    const l = Math.hypot(o[0]!, o[1]!, o[2]!);
    return [o[0]! / l, o[1]! / l, o[2]! / l];
  }
  /** The place on the ground (or `up` above it) under (px, py), or null (the sky). */
  groundAt(px: number, py: number, up = 0): { x: number; y: number; z: number } | null {
    const [a, b, c] = this.ray(px, py);
    if (c > -0.02) return null;
    const { eye } = this;
    const at = (t: number): number => eye.z + c * t - this.lift * (this.ground(eye.x + a * t, eye.y + b * t) + up);
    let t = Math.max(0, (this.lift * (this.top + up) - eye.z) / c);
    const end = (-1.5 + this.lift * up - eye.z) / c;
    const step = Math.max(0.12, (end - t) / 90);
    while (t < end && at(t) > 0) t += step;
    let lo = Math.max(0, t - step);
    let hi = t;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (at(mid) > 0) lo = mid;
      else hi = mid;
    }
    return { x: eye.x + a * hi, y: eye.y + b * hi, z: eye.z + c * hi };
  }
  /** The square in the picture that a room's floor fills (`up` above the ground), or null. */
  roomRect(x: number, y: number, up = 0): Rect | null {
    let [l, t, r, b] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < 4; i++) {
      const [u, v] = [x + (i & 1), y + (i >> 1)];
      const p = this.project(u, v, this.lift * (this.ground(u, v) + up));
      if (!p) return null;
      [l, t, r, b] = [Math.min(l, p.x), Math.min(t, p.y), Math.max(r, p.x), Math.max(b, p.y)];
    }
    return { x: l, y: t, w: r - l, h: b - t };
  }
  /** The part of the ground that may be in the picture: a box around it, at most `most` rooms from the place looked at. */
  bounds(most = 1e4): { minX: number; maxX: number; minY: number; maxY: number } {
    const o = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    for (const [px, py] of [[0, 0], [this.w, 0], [0, this.h], [this.w, this.h]] as const) {
      const [a, b, c] = this.ray(px, py);
      for (const z of [this.lift * this.top, -1]) {
        const t = c < -0.01 ? Math.min(most * 4, Math.max(0, (z - this.eye.z) / c)) : most * 4;
        const x = Math.min(this.x + most, Math.max(this.x - most, this.eye.x + a * t));
        const y = Math.min(this.y + most, Math.max(this.y - most, this.eye.y + b * t));
        o.minX = Math.min(o.minX, x);
        o.maxX = Math.max(o.maxX, x);
        o.minY = Math.min(o.minY, y);
        o.maxY = Math.max(o.maxY, y);
      }
    }
    return o;
  }
}
