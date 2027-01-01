// The birds of the air, the bats and the night moths (life/flocks.ts moves them): behind the
// text, the panes and, when they are far, the clouds.

import { type Draw, FAST, type Pass } from '../pass';
import type { Quads } from '../gl';
import type { SkyState } from '../state';
import { birdProgram, birdQuads, edgeOf, putBird } from '../life/birdgl';
import { Flock, type Kind, eyeOf } from '../life/flocks';
import type { Planner } from '../planner';
import { openSky, spot } from '../clear';
import { within } from '../world';
import { clamp } from '../../../../src/weather/worker/env';

const MOST = 4;
type Add = (kind: Kind, mode: Flock['mode'], n: number, o?: ConstructorParameters<typeof Flock>[5]) => void;
/** Somewhere between the two. */
type Range = (a: number, b: number) => number;

export class Birds implements Pass {
  readonly id = 'birds';
  private quads: Quads | null = null;
  private flocks: Flock[] = [];
  private readonly prog = birdProgram();
  constructor(private readonly plan: Planner) {}

  step(s: SkyState, dt: number): void {
    const { plan } = this;
    const r = Math.random;
    const R: Range = (a, b) => a + (b - a) * r();
    const eye = eyeOf(s.geom.W, s.geom.H);
    const over = openSky(s);
    const add: Add = (kind, mode, n, o = {}) => {
      if (this.flocks.length >= MOST) return;
      // Its middle is where the sky is free, and never behind the map.
      const p = spot(s, R(0.35, 0.8), (o.y ?? R(0.1, 0.3)) * s.geom.H, 20);
      if (p) this.flocks.push(new Flock(kind, mode, Math.round(n), eye, r, { over, ...o, x: p[0] / s.geom.W, y: p[1] / s.geom.H }));
    };
    if (plan.has('birds')) this.usual(s, add, R);
    if (plan.has('geese')) add('goose', 'wedge', R(9, 24), { z: r() < 0.35 ? R(42, 60) : R(80, 150), y: R(0.1, 0.24) });
    if (plan.has('crows')) add('crow', 'flock', R(5, 14), { z: R(32, 70) });
    if (plan.has('gulls')) this.gulls(add, R);
    if (plan.has('swallows')) this.swallows(add, R);
    if (plan.has('eagle')) {
      if (within(s.world, 'eagles') && r() < 0.25) add('greatEagle', 'soar', 1, { z: R(360, 480), radius: R(60, 85), life: 75, y: R(0.16, 0.26) });
      else add('eagle', 'soar', r() < 0.2 ? 2 : 1, { z: R(34, 52), radius: R(7, 11), life: R(48, 75), y: R(0.2, 0.3) });
    }
    if (plan.has('starlings')) add('starling', 'flock', s.quality > 0.7 ? 420 : 200, { z: 80, y: 0.24, ltr: false });
    if (plan.has('bats')) this.bats(add, R);
    if (plan.has('moths')) this.moths(add, R);
    if (plan.has('owl')) this.owl(add, R);
    if (!this.flocks.length) return;
    if (s.mix.heavy > 0.5 || s.flash.k > 0.4 || s.out < 0.4) for (const f of this.flocks) f.leave();
    for (const f of this.flocks) f.step(dt);
    plan.plan.wait(12);
    this.flocks = this.flocks.filter((f) => !f.done && s.out > 0.02);
  }
  /** What flies here at an hour like any other: each land has its own. */
  private usual(s: SkyState, add: Add, R: Range): void {
    const far = R(0, 1) < 0.4;
    const pick = (...f: (() => void)[]): void => f[Math.floor(R(0, f.length - 1e-6))]!();
    const crows = (): void => add('crow', 'flock', far ? R(8, 18) : R(3, 8), { z: far ? R(80, 120) : R(28, 46) });
    const finches = (): void => add('finch', 'flock', R(7, 16), { z: R(14, 24), y: R(0.16, 0.4) });
    const doves = (): void => add('dove', 'flock', R(9, 22), { z: R(30, 55) });
    const gulls = (): void => (far ? add('gull', 'flock', R(4, 9), { z: R(60, 90) }) : this.gulls(add, R));
    const ravens = (): void => add('raven', 'soar', 2, { z: R(36, 60), radius: R(7, 11), life: R(30, 45) });
    const geese = (): void => add('goose', 'wedge', R(5, 11), { z: R(130, 190) });
    const swallows = (): void => this.swallows(add, R);
    const { world: w } = s;
    const evil = within(w, 'evil') || s.look.foul > 0.5;
    if (s.day < 0.5) {
      const cold = this.plan.year.cold > 0.5;
      if (evil) return this.bats(add, R);
      if (cold) return this.owl(add, R);
      return pick(() => this.bats(add, R), () => this.moths(add, R));
    }
    if (evil) return pick(crows, crows, ravens, () => this.bats(add, R));
    if (within(w, 'coast')) return pick(gulls, gulls, gulls, geese);
    if (s.look.mirk > 0.5 || within(w, 'webs')) return pick(crows, ravens);
    if (within(w, 'marsh')) return pick(geese, geese, swallows, crows);
    if (s.look.shire > 0.5 || s.look.elven > 0.5 || within(w, 'kind')) return pick(finches, finches, doves, swallows);
    switch (s.placeTo) {
      case 'water': return pick(geese, swallows, crows);
      case 'heights': return pick(ravens, ravens, crows);
      case 'city': return pick(doves, doves, crows);
      case 'forest': return pick(finches, doves, crows);
      default: return pick(crows, finches, doves, geese);
    }
  }
  private gulls(add: Add, R: Range): void {
    add('gull', 'soar', R(2.5, 5.5), { z: R(28, 44), radius: R(7, 10), life: R(32, 46), y: R(0.18, 0.3) });
  }
  private swallows(add: Add, R: Range): void {
    add('swallow', 'dart', R(5, 9), { z: R(13, 18), y: R(0.2, 0.34), life: R(18, 28), radius: R(5, 7) });
  }
  private bats(add: Add, R: Range): void {
    add('bat', 'dart', R(1.6, 4.4), { z: R(8, 13), y: R(0.18, 0.38), life: R(14, 24), radius: R(2.4, 3.8) });
  }
  private moths(add: Add, R: Range): void {
    add('moth', 'dart', R(1.6, 4.4), { z: R(4.2, 6.4), y: R(0.26, 0.44), life: R(16, 26), radius: R(0.5, 0.8) });
  }
  private owl(add: Add, R: Range): void {
    add('owl', 'pass', 1, { z: R(15, 24), y: R(0.2, 0.36) });
  }

  wants(): number {
    return this.flocks.length ? FAST : 0;
  }
  back(d: Draw): void {
    const { s } = d;
    const prog = this.prog.get();
    if (!prog) return;
    const q = (this.quads ??= birdQuads(64));
    const clouds = d.left.clouds;
    const eye = eyeOf(s.geom.W, s.geom.H);
    // The far ones first.
    for (const f of [...this.flocks].sort((a, b) => b.birds[0]!.p[2] - a.birds[0]!.p[2])) {
      q.clear();
      const night = 1 - s.day;
      const a = f.show * s.lives * s.out * (1 - 0.8 * s.mix.fog) * (1 - 0.7 * s.spell);
      // The air lies between: what flies in a flock is paler the farther off, each bird for itself.
      const crowd = f.mode === 'flock' || f.mode === 'wedge';
      const far = (z: number): number => (f.kind === 'greatEagle' ? 0.62 : crowd ? 0.78 - 0.46 * clamp(z / 190, 0, 1) : 1 - 0.55 * clamp((z - 25) / 215, 0, 1));
      for (const b of f.birds) putBird(q, b, f.sp, a * far(b.p[2]) * 0.97);
      prog.use(d, {
        uEye: [eye.cx, eye.hy, eye.f, clouds ? clouds.h / clouds.k / s.geom.H : 0], uHide: f.kind === 'greatEagle' ? [200, 420] : [70, 170],
        uAir: [0, f.kind === 'bat' ? 0.05 + 0.16 * night : f.kind === 'owl' ? 0.01 + 0.13 * night : f.kind === 'moth' ? 0.4 : 0.01 + 0.045 * night], uEdge: edgeOf(s, f.kind),
      }, [clouds?.tex ?? d.noise]);
      d.blend('over');
      q.draw();
    }
  }
}
