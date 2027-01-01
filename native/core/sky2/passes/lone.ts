// The lone clouds: now and then one, two or three real bodies low under the high sheets (clouds.ts), more often none.
// Each begins as a few faint shreds on one level; they spread and join, and then it builds upwards; it is never at
// rest while it stands, and frays away from its thin places. Its pictures are made in the workshop (../sculptor.ts), a
// small tile at a time, for as long as it lives: what is shown is woven of its last three (a B-spline: neither its shape
// nor how fast that changes ever jumps), and how far it has grown is a threshold on the clock. Drawn into the clouds'
// own picture, over the sheets, so that the rays and the birds know of them.

import type { Draw } from '../pass';
import { Program, type Target, full } from '../gl';
import { type Rgb, type SkyState, mix3, times } from '../state';
import { clamp, lerp, sst } from '../../../../src/weather/worker/env';
import { Body, type Key, type Kind, Workshop, freeKey } from '../sculptor';
import type { CloudLight } from './clouds';
import { openSky } from '../clear';

const ONE = `
uniform sampler2D uA0, uB0, uA1, uB1, uA2, uB2;
uniform vec3 uMix;
uniform vec4 uAt;        // its foot's middle (px), its half width (px; under 0: seen from behind), its number
uniform vec4 uBox;       // its box: half the width, the foot, the height; how far off it is
uniform vec4 uLife;      // how far it has grown, how far it has gone, how much of it shows, how wide its rim is
uniform vec4 uLamps;     // the light from its left, above, right, behind
uniform vec3 uLit, uShade, uUnder, uAir;
uniform vec2 uFade;      // where the sky ends below, px
uniform float uMost;
uniform float uFoot;     // how much of it is there at its foot
uniform vec4 uSink;      // the colour of the rain's cover, and how far it has sunk into that
uniform vec3 uBack;      // where the light is, px, and how far its glow reaches through an edge
uniform float uBack2;    // how much of that is the moon's
float back = 1.0, narrow = 1.5;
// One of its pictures as it is now: the light, the sky's share, how much it hides (all times the last).
vec3 key(sampler2D sa, sampler2D sb, vec2 uv, float eaten) {
  vec4 a = textureLod(sa, uv, 0.0);
  if (a.a < 0.004) return vec3(0.0);
  float g = a.g / 0.7, d = uLife.x - g - eaten * (1.25 - 0.55 * a.a);
  float live = smoothstep(0.0, uLife.w + 0.35 * uLife.y, d);
  if (live <= 0.0) return vec3(0.0);
  vec4 l = textureLod(sb, uv, 0.0) / a.a; l *= l;
  l.w = pow(l.w, narrow) * back;
  float sky = a.r / a.a, sun = dot(l, uLamps); sky *= sky; sun *= 0.80 + 0.90 * sun;
  // Where it still grows, its front is a swelling of its own: lit by the side it turns to the light, thin at its rim.
  float young = (1.0 - smoothstep(0.02, 0.26, d)) * (1.0 - sat(uLife.y * 8.0));
  if (young > 0.0) {
    vec2 to = vec2(uLamps.z - uLamps.x, uLamps.y);
    vec2 n = vec2(textureLod(sa, uv + vec2(0.02, 0.0), 0.0).g, textureLod(sa, uv - vec2(0.0, 0.04 * uBox.x / uBox.z), 0.0).g) - a.g;
    float face = 0.5 + 0.5 * dot(n / (length(n) + 0.004), to / (length(to) + 0.1));
    sun = mix(sun, 0.75 * (uLamps.x + uLamps.y + uLamps.z) * mix(0.12, 0.72, face), young * 0.7); sky = mix(sky, mix(0.58, 0.86, face), young * 0.7);
  }
  return vec3(sun, sky, 1.0) * a.a * live;
}
void main() {
  vec2 p = P;
  vec2 q = vec2(p.x - uAt.x, uAt.y - p.y) / vec2(uAt.z, abs(uAt.z));
  float up = sat((q.y - uBox.y) / uBox.z);
  vec2 s = noise(q * 0.13 + uAt.w * vec2(0.37, 0.71) + vec2(uTime * 0.0009, -uTime * 0.0012)).rg - 0.5;
  q += s * 0.05 * (0.3 + 0.7 * up);
  vec2 uv = vec2(q.x / uBox.x * 0.5 + 0.5, 1.0 - (q.y - uBox.y) / uBox.z);
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) { o = vec4(0.0); return; }
  // As it goes it is eaten from its thin places inwards, unevenly.
  float eaten = uLife.y > 0.0 ? uLife.y * (0.35 + 1.5 * noise(q * 0.31 + uAt.w * 0.77).r + 0.5 * noise(q * 1.1 - uAt.w * 0.3).g) : 0.0;
  // (Only the edge that is near the light glows: never an outline all round.)
  vec2 to = p - uBack.xy; float far = dot(to, to) / (uBack.z * uBack.z);
  back = 1.7 * exp(-far * far) + 0.05 * exp(-far * 0.25);
  if (back > 0.01) {
    // And only where the cloud ends towards it: what lies behind more of the cloud gets none. Wide where the cloud is thin, gone where it is thick.
    vec2 d = -to / (length(to) + 1.0) * vec2(sign(uAt.z), 1.0) / vec2(2.0 * abs(uAt.z) * uBox.x, abs(uAt.z) * uBox.z);
    float before = 0.0;
    for (int i = 1; i <= 4; i++) before += textureLod(uA1, uv + d * uBack.z * 0.045 * float(i), 0.0).a * (i < 3 ? 0.35 : 0.15);
    float thin = noise(q * 0.55 + uAt.w * 0.53).r * 0.65 + noise(q * 1.7 - uAt.w * 0.21).g * 0.35;
    thin = smoothstep(0.36, 0.66, thin);
    float open = 1.0 - before;
    back *= mix(1.0, open * open * mix(0.45, 1.8, thin), uBack2);
    narrow = mix(1.5, mix(2.4, 0.9, thin), uBack2);
  }
  vec3 k = key(uA1, uB1, uv, eaten) * uMix.y + key(uA2, uB2, uv, eaten) * uMix.z;
  if (uMix.x > 0.001) k += key(uA0, uB0, uv, eaten) * uMix.x;
  // (The foot goes over into the haze under it.)
  float a = k.z * mix(uFoot, 1.0, smoothstep(0.14, 0.50, up)) * uLife.z * held(p) * (1.0 - smoothstep(uFade.x, uFade.y, p.y));
  if (a < 0.002) { o = vec4(0.0); return; }
  float sun = k.x / k.z, sky = k.y / k.z;
  // Its foot is in its own shadow.
  float foot = smoothstep(0.16, 0.62, up);
  sky *= mix(0.62, 1.0, foot); sun *= mix(0.40, 1.0, foot);
  vec3 c = uLit * sun + mix(uUnder, uShade, smoothstep(0.05, 0.62, sky));
  // The air before it: it is of the same haze as the veils, the foot (which one sees along) more than the crown.
  c = mix(c, uAir, min(1.0, uBox.w * mix(1.35, 0.85, foot)));
  c = mix(c, uSink.rgb, uSink.a);
  // The sky darkens downwards, and they with it.
  c *= mix(1.0, 0.56, smoothstep(uFade.x * 0.55, uFade.y * 0.95, p.y));
  if (uFlash.z > 0.0) {
    vec2 v = (p - uFlash.xy) / uSize.x * vec2(1.0, 1.35); float r = dot(v, v);
    c += vec3(0.74, 0.82, 1.0) * uFlash.z * (1.25 * exp(-r * 55.0) + 0.60 * exp(-r * 8.0) + 0.10) * (0.08 + 1.35 * sky * sky);
  }
  // Never above what the text can bear.
  float l = luma(c); c *= min(1.0, (l < uMost * 0.6 ? l : uMost * (1.0 - 0.4 * exp(-(l - uMost * 0.6) / (uMost * 0.4)))) / max(l, 1e-4));
  o = dithered(vec4(c, 1.0) * a);
}`;

/** Its pictures' dots a logical px. */
const FINE = 0.95;
/** How wide they are, how low their foot stands: shares of the height; how fast they go: heights a second. */
const WIDE: Record<Kind, readonly [number, number]> = { tower: [0.20, 0.27], heap: [0.19, 0.28] };
/** They have one base: a near one's foot stands at the first, a far one's lower, at the second, and it is that much smaller. */
const FOOT = [0.455, 0.515] as const;
const FAR = 0.58;
/** How much of the air's colour is before a near one and a far one. */
const HAZE = [0.30, 0.52] as const;
const PACE = -0.0009;
/** How long one grows, stays and goes, s: at least, and up to so much more. */
const GROW = [70, 25] as const;
const STAY = [110, 170] as const;
const GO = [40, 25] as const;
/** How many there may be at once; about so long a sky keeps to its number, s; and how likely each number (0, 1, 2) is. */
const LIKELY = [0.30, 0.50, 0.20] as const;
const KEEPS = 240;
/** From one of its pictures to the next at least so long, s. */
const KEY_S = 9;
/** So much older, s, is each picture's shape than the last: more is livelier, and softer at the edges (three are shown at once). */
const AGES = 5;
/** In a page of a browser (check.ts, the films) the first are built at once and stand there grown, as if the sky had been on for some minutes: the app never waits. */
const FILM = typeof document !== 'undefined' && !(globalThis as { loneAsApp?: boolean }).loneAsApp;

interface Lone {
  body: Body;
  /** The last three, oldest first; the next, when it is made. */
  keys: Key[];
  next: Key | null;
  /** When the first of them took its place, how long until the next does, and when that one was begun, s. */
  at: number; every: number; begun: number;
  /** How long the next one is given; how old its shape is, s. */
  given: number; age: number;
  /** Its foot's middle and its half width, px. */
  x: number; y: number; w: number; flip: boolean; moon: boolean; v: number; no: number;
  /** How far off it is, 0 to 1. */
  far: number;
  born: number; grow: number; stay: number; gone: number; going: number;
}

export class Lones {
  private readonly one = new Program('a lone cloud', ONE, undefined, ['uA0', 'uB0', 'uA1', 'uB1', 'uA2', 'uB2']);
  private readonly shop = new Workshop();
  private all: Lone[] = [];
  /** The one that is built and not yet born. */
  private coming: { body: Body; key: Key | null; wide: number; far: number } | null = null;
  /** Chance: in the films the same for the same hour of the clock and light, and another for another. */
  private R: () => number = Math.random;
  /** How far the rain's cover has closed, how far the clouds have come at all (from the last picture). */
  private low = 0;
  private here = 0;
  private many = 1;
  private until = 0;
  private no = 0;
  private T = 0;
  /** Left of this is the text and the dark beside it, px. */
  private edge = 0;
  /** The free sky where it is too narrow for a cloud, px. */
  private strip: readonly [number, number] | null = null;
  private W = 0;
  private H = 0;
  private first = FILM;
  private no0 = 0;
  /** Not another before this, s: they never come two at a time. */
  private pause = 0;

  event(name: string): void {
    if (name === 'jump') for (const c of this.all.splice(0)) this.drop(c);
    // (`#weather test`: one is wanted, as soon as it is made.)
    if (name === 'sky.lone') [this.many, this.until, this.pause] = [1, this.T + 2 * KEEPS, 0];
  }
  /** Is there one, or will there be? */
  get some(): boolean {
    return this.all.length > 0;
  }
  private drop(c: Lone): void {
    new Set([...c.keys, ...(c.next ? [c.next] : [])]).forEach(freeKey);
    c.body.free();
  }

  step(s: SkyState, dt: number): void {
    const T = (this.T = s.T);
    const { W, H } = s.geom;
    if (this.W && (this.W !== W || this.H !== H)) for (const c of this.all) (c.x *= W / this.W), (c.y *= H / this.H), (c.w *= H / this.H);
    if (FILM && !this.W) {
      let n = (Math.imul(Math.floor(s.date() / 3.6e6), 0x9e3779b1) ^ Math.imul(Math.round(s.light.x) + (s.turn ? 7 : 3), 0x85ebca6b)) >>> 0;
      this.R = () => ((n = (Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0), ((n ^ (n >>> 13)) >>> 0) / 2 ** 32);
      for (let i = 0; i < 5; i++) this.R();
    }
    [this.W, this.H] = [W, H];
    this.edge = Math.max(s.band, s.geom.out.x + 82 * s.geom.cell.w + 0.06 * W);
    // (Beside a dock with less room than half a cloud: in what there is, its middle where the sky is free, and its foot not behind the map.)
    const [from, to] = openSky(s);
    this.strip = to < W && to - this.edge < 0.12 * H ? [from, to] : null;
    if (s.out < 0.003) return;
    // Bad weather has its own clouds, a clear sky none.
    const may = s.cover > 0.12 && s.grey < 0.45 && s.mix.rain + s.mix.snow < 0.2;
    this.first &&= may;
    if (T > this.until) {
      this.until = T + KEEPS * (0.6 + 0.8 * this.R());
      let r = this.R();
      this.many = Math.max(0, LIKELY.findIndex((p) => (r -= p) < 0));
      if (FILM && !this.no0++) this.many = this.R() < 0.7 ? 1 : 2;
    }
    const w = 1 + s.wind.gust * 0.15;
    for (const c of [...this.all]) {
      c.x += c.v * w * H * dt;
      // (It goes in time not to come behind the text.)
      if (c.gone < 0 && (T > c.born + c.grow + c.stay || (this.strip ? c.x < this.strip[0] : c.x - c.w + c.v * H * GO[0] < this.edge))) [c.gone, c.going] = [T, GO[0] + GO[1] * this.R()];
      // (In bad weather it does not fray: it sinks into the cover that closes before it; under a sky that clears it thins out with the veils.)
      if ((c.gone >= 0 && T > c.gone + c.going) || (!may && (this.low > 0.7 || this.here < 0.04))) {
        this.drop(c);
        this.all.splice(this.all.indexOf(c), 1);
        continue;
      }
      // (Its turn: the next takes its place when it is there and the time has come.)
      if (c.next && T >= c.at + c.every) {
        const old = c.keys.shift()!;
        if (!c.keys.includes(old)) c.body.back(old);
        c.keys.push(c.next);
        // (The later one is made, the longer the next is given.)
        [c.next, c.at, c.every] = [null, T, c.given];
      }
    }
    // (By the clock, so that fewer pictures a second do not mean slower clouds; one piece in an ordinary one.)
    for (let i = 0, n = clamp(Math.round(dt * 20), 1, 4); i < n; i++) this.piece(s);
    if (this.first && may) {
      this.first = false;
      for (let i = 0; i < this.many; i++) {
        while (!this.coming?.key) this.piece(s);
        if (!this.begin(s, true)) break;
      }
      this.pause = T + 60;
    }
    const there = this.all.filter((c) => c.gone < 0).length;
    if (may && this.coming?.key && there < this.many && T > this.pause) this.pause = T + (this.begin(s, false) ? 25 + 50 * this.R() : 5);
  }

  /** One small piece of what is to be built: the picture that is wanted soonest; else the next cloud. */
  private piece(s: SkyState): void {
    if (!this.shop.ready()) return;
    const going = this.all.find((c) => c.body.busy) ?? (this.coming?.body.busy ? null : this.all.filter((c) => !c.next).sort((a, b) => a.at + a.every - b.at - b.every)[0]);
    if (going) {
      if (!going.body.busy) going.begun = this.T;
      const k = going.body.step(this.shop, going.age + AGES);
      if (k) {
        going.next = k;
        going.age += AGES;
        going.given = Math.max(KEY_S, (this.T - going.begun) * 1.15 * Math.max(1, this.all.length));
      }
      return;
    }
    if (!this.coming) {
      const kind: Kind = !this.moon(s) && this.R() < 0.3 ? 'tower' : 'heap';
      const far = this.moon(s) ? 0 : this.R();
      const wide = lerp(...WIDE[kind], this.R()) * lerp(1, FAR, far) * Math.min(s.geom.H, s.geom.W * 0.8);
      this.coming = { body: new Body(kind, this.R, Math.round(wide * FINE)), key: null, wide, far };
    }
    this.coming.key ??= this.coming.body.step(this.shop, 0);
  }

  /** Is the moon where one could pass before it, and none does? */
  private moon(s: SkyState): boolean {
    return s.moon.show > 0.3 && s.moon.x > (this.strip?.[0] ?? this.edge) && s.moon.y < 0.46 * s.geom.H && !this.all.some((c) => c.moon);
  }

  /** The one that waits takes a place where there is room for all its life; false: there is none. */
  private begin(s: SkyState, grown: boolean): boolean {
    const { W, H } = s.geom;
    const { body, key, wide, far } = this.coming!;
    const R = this.R;
    const w = wide / 2, tall = w * (body.box.h - 0.6);
    // (To the right of the text; of a dock at the edge it needs no more than a corner.)
    const dock = s.rims.find((p) => p.h > 0.9 * H && p.x > 0.5 * W && p.x + p.w > W - 8);
    const [x0, x1] = [this.edge + w, (dock?.x ?? W) - w];
    const life = GROW[0] + STAY[0] + STAY[1] * R();
    const v = PACE * lerp(1.1, 0.7, far);
    // (So far to the right that it has gone before it comes behind the text, if there is room.)
    const { strip } = this;
    const from = strip ? lerp(strip[0], strip[1], 0.45) : Math.min(Math.max(x0, x1), x0 - v * H * (life + GO[0]) * (grown ? 0.4 : 1));
    // Now and then one passes before the moon.
    const m = s.moon;
    const moon = this.moon(s) && far === 0 && R() < (FILM ? 1 : 0.4);
    for (let i = 0; i < 40; i++) {
      let [x, y] = [lerp(from, strip ? strip[1] - 0.1 * w : Math.max(from, x1), R()), (lerp(...FOOT, far) + 0.004 * R()) * H];
      if (moon && i < 20) [x, y] = [m.x + w * (grown ? 0.35 + 0.2 * R() : 0.4 + 0.5 * R()), Math.max(0.29 * H, m.y + tall * (0.36 + 0.2 * R()))];
      const free = this.all.every((o) =>
        [0, life].every((t) => Math.abs(o.x + o.v * H * t - x - v * H * t) > o.w + w + 0.05 * H) && (o.x - x) * (o.x + o.v * H * life - x - v * H * life) > 0);
      if (!free) continue;
      this.coming = null;
      const grow = GROW[0] + GROW[1] * R();
      this.all.push({
        body, keys: [key!, key!, key!], next: null, at: s.T, every: KEY_S, begun: s.T, given: KEY_S, age: 0, x, y, w, flip: R() < 0.5, far, moon: moon && i < 20, v, no: this.no++ % 97,
        born: grown ? s.T - grow - 10 : s.T, grow, stay: life - GROW[0], gone: -1, going: 1,
      });
      return true;
    }
    return false;
  }

  /** Into the clouds' picture, which is bound, over what is there, in the light that all of it has; `low`: how far the rain's cover has closed. */
  draw(d: Draw, pic: Target, light: CloudLight, low: number): void {
    [this.low, this.here] = [low, light.here];
    if (!this.all.length) return;
    const { s } = d;
    const { W, H } = s.geom;
    const { turn: t, light: l } = s;
    const pal = t?.palette ?? 0;
    // (At the turn of the day its shaded side is plum, as the sky is behind it: never the grey of the day.)
    const dim = light.shade[0] * 0.3 + light.shade[1] * 0.59 + light.shade[2] * 0.11, late = t?.kind === 'set' ? sst(0.5, 0.95, t.p) * sst(0, 0.3, pal) : 0;
    const shade = mix3(light.shade, times([1.20, 0.86, 1.22], dim * (1 - 0.62 * late)), pal * 0.9);
    const air = mix3(light.air, times([1.20, 0.86, 1.22], light.air[0] * 0.3 + light.air[1] * 0.59 + light.air[2] * 0.11), late * 0.5);
    // (It leaves the light before the veils do, which are higher; what is left on it then is plum, not brown.)
    const lit = mix3(times(light.lit, lerp(1.0, 1.25, pal)), shade, late * 0.85);
    const under = mix3(times(shade, 0.60), times(air, 0.8), 0.25);
    // (Low down the night is nearly black, and so are they; but not the one before the moon.)
    const night = lerp(0.36, 1, s.day);
    const sink = sst(0.06, 0.5, low), shows = light.all * (1 - sst(0.18, 0.68, low)) * sst(0, 0.12, light.here);
    d.blend('over');
    for (const c of this.all) {
      const { box } = c.body;
      const [x0, x1] = [c.x - c.w * box.x, c.x + c.w * box.x];
      if (x1 < 0 || x0 > W) continue;
      const grown = clamp((s.T - c.born) / c.grow, 0, 1), gone = c.gone < 0 ? 0 : clamp((s.T - c.gone) / c.going, 0, 1);
      const u = clamp((s.T - c.at) / c.every, 0, 1);
      // Where the light stands from here: beside, above; or behind, when it is in the window.
      const [dx, dy] = [l.x - c.x, c.y - c.w * 0.4 - l.y];
      const r = Math.hypot(dx, dy) || 1;
      const near = 1 - sst(0.35 * H, H, r), dusk = c.moon ? 1 : night;
      // (By day never from straight above: a light from one side is what gives a body its form. It goes over at noon.)
      const ax = dx / r, tx = Math.abs(ax) < 0.9 ? 0.9 * Math.tanh(ax * 5) : ax;
      const bx = lerp(ax, tx, s.day * (1 - pal)), sx = bx * (c.flip ? -1 : 1), sy = Math.sign(dy) * Math.sqrt(Math.max(0, 1 - bx * bx));
      const side = 1.12 * (1 - 0.6 * near);
      const [a, b, e] = c.keys as [Key, Key, Key];
      this.one.use(d, {
        uMix: [0.5 * (1 - u) ** 2, 0.5 + u * (1 - u), 0.5 * u * u],
        uAt: [c.x, c.y, c.flip ? -c.w : c.w, c.no], uBox: [box.x, box.y, box.h, lerp(...HAZE, c.far)],
        uLife: [1.34 * (grown * (1.12 - 0.12 * grown)), gone * 1.15, shows * lerp(1, 0.88, c.far) * sst(0, 0.05, grown) * lerp(0.42, 1, sst(0.05, 0.5, grown)) * (1 - sst(0.75, 1, gone)), lerp(0.26, 0.07, sst(0, 0.55, grown))],
        uLamps: [Math.max(0, -sx) ** 1.3 * side, Math.max(0, sy) ** 1.6 * side * 0.85, Math.max(0, sx) ** 1.3 * side, 0.12 + 1.25 * near + 0.35 * pal],
        uLit: times(lit, dusk), uShade: times(shade, dusk), uUnder: times(under, dusk), uAir: times(air, dusk), uSink: [...times(shade, 0.78 * dusk), sink * 0.92], uBack: [l.x, l.y, H * 0.115], uBack2: (1 - s.day) * (1 - pal), uFade: [H * 0.535, H * 0.615], uMost: light.most * 0.94,
        // (What has the moon behind it lets nothing of its disc through.)
        uFoot: lerp(0.66, 1, (1 - s.day) * (1 - pal)),
      }, [a.a.tex, a.b, b.a.tex, b.b, e.a.tex, e.b]);
      full(pic, [x0, c.y - c.w * (box.y + box.h), x1 - x0, c.w * box.h]);
    }
  }
}
