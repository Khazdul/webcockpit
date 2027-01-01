// The zones' own pictures (zones/): which one stands where the character is, how one goes over into the next, what is on the
// horizon behind them, and what goes about in them. Where a zone has none for a kind of place, today's are drawn (ground.ts) as if there were no zones.
//
// No more than two lands are there at once, and no more pictures kept than that: each is made when it is wanted, a part at each
// picture of the sky, and comes over the last one when all of it is there.

import type { Draw } from '../../pass';
import { type Later, Program, type Target, full } from '../../gl';
import { PLACES, type SkyState, goAlong } from '../../state';
import { HORIZON } from '../../../zones';
import { type Look as PlaceLook, TRAITS, type Trait, isInside } from '../../../place-look';
import type { PlaceKind } from '../../../place';
import { sst } from '../../../../../src/weather/worker/env';
import type { Air, Lit } from './air';
import { Land, paintSmall, shapesProgram } from './draw';
import { Stand } from './grown';
import { FAR_BEST, FAR_TOP, SHAPES, farKey, farLook, farThings } from './horizon';
import type { Lay } from './place';
import { Drawn, type Hearth } from './scenes';
import { Turns } from './turns';
import { type Which, landsOf, solid } from './which';
import type { Woods } from './woods';
import { drawnFor } from './zones';
import { type Goer, type Scene, type Zone, isWood, sceneFor } from './zones/zone';

/** From one land to another, s; and the horizon, that nobody is to see change. */
const TURN_S = 3.4;
const FAR_S = 9;
const SEEN = 0.004;
/** The first row of a land's picture, part of the height, as in air.ts. */
const TOP = 0.6;
/** How high the strip is that a goer is drawn in, part of the height; its foot in it, px of 1440; half of what is laid, px. */
const STRIP = 0.14, FOOT = 190, HALF = 170, GOER_X = 400;
/** It comes and goes in so long, s. */
const FADE_S = 5;

/** What a picture of today's has to be said to be, for a zone that takes one of them as its own. */
const SAID: Readonly<Partial<Record<Which, Partial<Record<Trait, number>>>>> = {
  town: {}, shire: { shire: 1 }, elven: { elven: 1 }, foul: { foul: 1 }, wood: {}, mirkwood: { mirk: 1, web: 1 }, lightwood: { shire: 1 },
};
/** For checks (check.ts): what goes about in a land comes at once. */
export const goers = { soon: false };

interface Slot {
  key: string;
  no: number;
  scene: Scene;
  seat: number;
  land: Land | Stand;
  shapes: Later | null;
  hearths: Hearth[];
  /** Who goes about in it: which, since when, s (under 0: not yet); and whether its little picture is drawn. */
  goer: { who: Goer; t: number; drawn: Target | null } | null;
}

/** Those that are there or come; the others are done with. */
const held = <T extends { key: string; land: Land | Stand }>(slots: readonly T[], { on, next }: Turns): T[] =>
  slots.filter((l) => l.key === on || l.key === next || void l.land.free());

export class Zoned {
  private readonly turns = new Turns(TURN_S);
  private readonly far = new Turns(FAR_S);
  private slots: Slot[] = [];
  private farSlots: { key: string; no: number; land: Land }[] = [];
  private farShapes: Later | null = null;
  private readonly shapes = new Map<string, Later>();
  private want: { key: string; scene: Scene; seat: number; zone: Zone } | null = null;
  private wantFar = '';
  /** Today's lands go by the state's own place, until a zone's stands before them: then by this one, that waits where it was. */
  private own: { p: Record<PlaceKind, number>; l: Record<Trait, number>; to: PlaceKind; look: Readonly<PlaceLook> } | null = null;
  private last: { to: PlaceKind; look: Readonly<PlaceLook> } | null = null;
  private atOnce = true;
  private readonly going = new Program('goes about', `
uniform sampler2D uPic;
uniform vec4 uAt;           // where its foot is, and where that is in its picture, px
uniform vec2 uK;            // how much, how high its picture is, px
uniform vec3 uFar, uNear, uLit, uLamp;
void main() {
  vec2 q = P - uAt.xy + uAt.zw; if (q.y < 0.0 || q.y > uK.y) { o = vec4(0.0); return; }
  vec4 l = textureLod(uPic, vec2(q.x / uSize.x, q.y / uK.y), 0.0); float a = l.a, air = l.r / max(a, 1e-3);
  o = dithered(vec4((mix(uNear, uFar, air) + uLit * (l.g / max(a, 1e-3)) * (1.0 - air)) * a + uLamp * l.b, a) * uK.x);
}`, undefined, ['uPic']);

  constructor(private readonly air: Air, private readonly woods: Woods) {}

  jump(): void {
    this.atOnce = true;
  }
  /** Something is on its way: close pictures. */
  get busy(): boolean {
    return this.turns.next !== null;
  }
  /** One of them is a water: it moves more than the others. */
  get wet(): boolean {
    return this.slots.some((l) => !isWood(l.scene) && !!l.scene.water);
  }
  /** Any of its own lands is there, or shall be. */
  get here(): boolean {
    return this.turns.on !== '' || this.turns.next !== null;
  }

  step(s: SkyState, dt: number): void {
    // (Under a roof nothing of it is seen: what was stays, until one is out again.)
    let as: Which | null = null;
    if (!isInside(s.placeTo)) {
      const zone = drawnFor(s.lookTo.land), at = zone && sceneFor(zone, s.lookTo);
      this.want = at && 'key' in at ? { ...at, zone: zone! } : null;
      as = at && 'as' in at ? at.as : null;
      const h = this.want && !isWood(this.want.scene) ? HORIZON[s.lookTo.land!] : undefined;
      if (!this.want || !isWood(this.want.scene)) this.wantFar = h ? farKey(h) : '';
    }
    const key = this.want?.key ?? '';
    const unseen = this.atOnce || s.out < SEEN;
    this.today(s, dt, key, as);
    // (Who walks into a zone long after the start sees it come.)
    if (this.atOnce && !key && !this.here && s.T > 1) this.atOnce = false;
    if (unseen) this.turns.jump(key), this.far.jump(this.wantFar);
    else {
      this.turns.step(key, dt, (next) => (this.turns.on !== '' || this.settled(s)) && (next === '' || this.made(next)));
      this.far.step(this.wantFar, dt, (next) => next === '' || !!this.farSlots.find((f) => f.key === next)?.land.ready);
    }
    this.hold();
    for (const l of this.slots) l.land.step(dt), this.goes(s, l, dt);
    for (const f of this.farSlots) f.land.step(dt);
  }
  private made(key: string): boolean {
    const l = this.slots.find((o) => o.key === key);
    return !!l && l.land.ready;
  }

  // ---- today's lands beside them
  private today(s: SkyState, dt: number, key: string, as: Which | null): void {
    const last = this.last ?? { to: s.placeTo, look: s.lookTo };
    if (!this.own && (key || as)) this.own = { p: { ...s.place }, l: { ...s.look }, ...last };
    const { own } = this;
    if (!key) this.last = { to: s.placeTo, look: s.lookTo };
    if (!own) return;
    if (!key) [own.to, own.look] = [s.placeTo, as ? { ...s.lookTo, mirk: 0, shire: 0, web: 0, elven: 0, foul: 0, ...SAID[as] } : s.lookTo];
    if (!key && !this.turns.share('')) {
      for (const p of PLACES) own.p[p] = p === own.to ? 1 : 0;
      for (const t of TRAITS) own.l[t] = own.look[t];
    } else goAlong(own.p, own.l, own.to, own.look, dt);
    const same = !as && !this.here && PLACES.every((p) => Math.abs(own.p[p] - s.place[p]) < SEEN) && TRAITS.every((t) => Math.abs(own.l[t] - s.look[t]) < SEEN);
    if (!key && same) this.own = null;
  }
  /** Today's have come to rest: only one of them is there, that a zone's may come over. */
  private settled(s: SkyState): boolean {
    const k = Object.values(landsOf(this.own?.p ?? s.place, this.own?.l ?? s.look, 1)), most = Math.max(...k);
    return k.reduce((a, b) => a + b, 0) - most < 0.06;
  }
  /** How much there is of each of today's lands. */
  left(s: SkyState): Record<Which, number> {
    const l = landsOf(this.own?.p ?? s.place, this.own?.l ?? s.look, solid(s.out)), k = this.here ? this.turns.share('') : 1;
    if (k < 1) for (const w of Object.keys(l) as Which[]) l[w] *= k;
    return l;
  }

  // ---- the pictures
  /** A slot for each that is there or comes, and for no other. */
  private hold(): void {
    const { turns, far, want } = this;
    const free = (l: readonly { no: number }[]): number => (l.some((o) => o.no === 0) ? 1 : 0);
    this.slots = held(this.slots, turns);
    if (want && (turns.on === want.key || turns.next === want.key) && !this.slots.some((l) => l.key === want.key)) this.slots.push(this.slot(want, free(this.slots)));
    this.farSlots = held(this.farSlots, far);
    const h = this.wantFar;
    if (h && (far.on === h || far.next === h) && !this.farSlots.some((l) => l.key === h)) {
      this.farShapes ??= shapesProgram('horizon', SHAPES);
      const [what, high] = h.split(' ') as [Parameters<typeof farThings>[0]['what'], string], no = free(this.farSlots);
      // (So far off half the dots are enough.)
      this.farSlots.push({ key: h, no, land: new Land(this.air.made, `far ${no}`, FAR_TOP, (W, H) => farThings({ what, high: +high }, W, H), this.farShapes, 0.5) });
    }
  }
  private slot({ key, scene, seat, zone }: NonNullable<Zoned['want']>, no: number): Slot {
    if (zone.shapes && !this.shapes.has(zone.id)) this.shapes.set(zone.id, shapesProgram(zone.id, zone.shapes));
    const slot: Slot = { key, no, scene, seat, shapes: this.shapes.get(zone.id) ?? null, hearths: [], goer: null, land: null as unknown as Land };
    slot.land = isWood(scene)
      ? this.woods.stand(`zone ${no}`, (o) => scene.grow(o, seat))
      : new Land(this.air.made, `zone ${no}`, scene.top ?? TOP, (W, H) => {
          const m = scene.make(W, H, seat);
          slot.hearths = m.hearths ?? [];
          return m.things;
        }, slot.shapes);
    return slot;
  }

  /** The horizon first, then the lands; `where`: lays each where it is to be. */
  back(d: Draw, where: Lay): void {
    const { s } = d, out = solid(s.out) * s.lands, all = this.atOnce;
    this.atOnce = false;
    const open = this.slots.reduce((k, l) => (isWood(l.scene) ? k : k + this.turns.share(l.key)), 0);
    for (const f of this.farSlots) {
      const pic = f.land.picture(d, all), k = this.far.share(f.key) * open * out;
      if (pic && all) f.land.seen = 1;
      if (pic && k > SEEN) where.one(d, FAR_BEST, FAR_TOP, [], () => this.air.one(d, f.land, pic, farLook(f.key), [], k));
    }
    // (What comes lies over what goes.)
    for (const key of [this.turns.on, this.turns.next]) {
      const l = this.slots.find((o) => o.key === key);
      if (!l) continue;
      // (Drawn also before there is anything of it: then it can come.)
      const pic = l.land.picture(d, all), k = this.turns.share(l.key) * out;
      if (pic && all) l.land.seen = 1;
      if (!pic || k <= SEEN) continue;
      const { scene, land, seat } = l, best = scene.best[seat] ?? scene.best[0]!;
      if (isWood(scene)) where.one(d, best, 0, [], () => this.goer(d, l, k, this.woods.wood(d, land as Stand, scene.like, k, scene, scene.lamps?.[seat])));
      else where.one(d, best, Math.min(scene.from, scene.nightly ?? 1), scene.above?.(s.geom.W, s.geom.H) ?? [], () => this.goer(d, l, k, this.air.one(d, land as Land, pic, scene, l.hearths, k)));
    }
  }

  // ---- who goes about there
  private goes(s: SkyState, l: Slot, dt: number): void {
    if (!l.scene.goers?.length) return;
    const g = l.goer;
    if (g) {
      g.t += dt;
      if (g.t < g.who.seconds) return;
    }
    const fit = l.scene.goers.filter((o) => !o.when || (o.when === 'day' ? s.day > 0.5 : s.day < 0.5)), who = fit[Math.floor(s.random() * fit.length)];
    if (!who) return void (l.goer = null);
    const [a, b] = who.every, wait = goers.soon ? 0 : (a + (b - a) * s.random()) * (g ? 1 : 0.4);
    l.goer = { who, t: -wait, drawn: null };
  }
  private goer(d: Draw, l: Slot, k: number, lit: Lit | null): void {
    const g = l.goer, { s } = d, { W, H } = s.geom, u = H / 1440;
    if (!lit || !g || g.t < 0 || !s.shows.life || !s.lives || (l.shapes && (l.shapes.failed || !l.shapes.get())) || !this.air.made.get()) return;
    const pic = d.picture(`land goer ${l.no}`, 1, STRIP);
    if (g.drawn !== pic) {
      const o = new Drawn(W, H);
      g.who.make(o, GOER_X);
      paintSmall(d, pic, STRIP, this.air.made, l.shapes, o.things);
      g.drawn = pic;
    }
    const { from, to, seconds, bob } = g.who, p = g.t / seconds, much = sst(0, FADE_S, g.t) * sst(0, FADE_S, seconds - g.t) * s.lives * k;
    if (much < SEEN) return;
    const x = W - (from[0] + (to[0] - from[0]) * p) * u, y = (from[1] + (to[1] - from[1]) * p + (bob ? bob[0] * Math.sin((g.t / bob[1]) * 6.283) : 0)) * u;
    d.blend('over');
    this.going.use(d, { uAt: [x, y, W - GOER_X * u, FOOT * u], uK: [much, H * STRIP], uFar: lit.far, uNear: lit.near, uLit: lit.lit, uLamp: lit.lamp }, [pic.tex]);
    full(d.to, [x - HALF * u, y - FOOT * u, 2 * HALF * u, H * STRIP]);
  }
}
