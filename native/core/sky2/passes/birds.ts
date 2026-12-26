// The birds of the air, and the bats (life/flocks.ts moves them): behind the
// text, the panes and, when they are far, the clouds.

import { type Draw, FAST, type Pass } from '../pass';
import type { Later, Quads } from '../gl';
import type { SkyState } from '../state';
import { birdQuads, edgeOf, putBird } from '../life/birdgl';
import { Flock, type Kind, eyeOf } from '../life/flocks';
import { type Life, openSky } from '../life/life';
import { within } from '../life/world';

const MOST = 4;

export class Birds implements Pass {
  readonly id = 'birds';
  private quads: Quads | null = null;
  private flocks: Flock[] = [];
  constructor(private readonly life: Life, private readonly prog: Later) {}

  step(s: SkyState, dt: number): void {
    const { life } = this;
    const r = Math.random;
    const R = (a: number, b: number): number => a + (b - a) * r();
    const eye = eyeOf(s.geom.W, s.geom.H);
    const over = openSky(s);
    const add = (kind: Kind, mode: Flock['mode'], n: number, o: ConstructorParameters<typeof Flock>[5] = {}): void => {
      if (this.flocks.length < MOST) this.flocks.push(new Flock(kind, mode, Math.round(n), eye, r, { over, ...o }));
    };
    if (life.has('birds')) this.usual(s, add, R);
    if (life.has('geese')) add('goose', 'wedge', R(9, 24), { z: r() < 0.35 ? R(42, 60) : R(80, 150), y: R(0.1, 0.24) });
    if (life.has('swans')) add('swan', 'wedge', R(3, 8), { z: R(55, 90), y: R(0.14, 0.28) });
    if (life.has('crows')) add('crow', 'flock', R(5, 14), { z: R(32, 70) });
    if (life.has('gulls')) add('gull', 'soar', R(2, 5), { z: R(30, 48), radius: R(7, 11), life: R(30, 45) });
    if (life.has('swallows')) add('swallow', 'dart', R(5, 9), { z: R(13, 18), y: R(0.2, 0.34), life: R(18, 28), radius: R(5, 7) });
    if (life.has('eagle')) {
      if (within(s.world, 'eagles') && r() < 0.25) add('greatEagle', 'soar', 1, { z: R(360, 480), radius: R(60, 85), life: 75, y: R(0.16, 0.26) });
      else add('eagle', 'soar', r() < 0.2 ? 2 : 1, { z: R(38, 62), radius: R(7, 11), life: R(48, 75), y: R(0.2, 0.3) });
    }
    if (life.has('starlings')) add('starling', 'flock', s.quality > 0.7 ? 420 : 200, { z: 80, y: 0.24, ltr: false });
    if (life.has('bats')) add('bat', 'dart', R(3, 8), { z: R(6, 10), y: R(0.18, 0.4), life: R(12, 22), radius: R(1.8, 3) });
    if (life.has('owl')) add('owl', 'pass', 1, { z: R(11, 18), y: R(0.22, 0.4) });
    if (!this.flocks.length) return;
    if (s.mix.heavy > 0.5 || s.flash.k > 0.4 || s.out < 0.4) for (const f of this.flocks) f.leave();
    for (const f of this.flocks) f.step(dt);
    life.plan.wait(12);
    const had = this.flocks.length;
    this.flocks = this.flocks.filter((f) => !f.done && s.out > 0.02);
    // Sometimes one of them has left something.
    if (this.flocks.length < had && s.day > 0.4) life.plan.after('feather', 0.3);
  }
  /** What flies here on a day like any other. */
  private usual(s: SkyState, add: (kind: Kind, mode: Flock['mode'], n: number, o?: ConstructorParameters<typeof Flock>[5]) => void, R: (a: number, b: number) => number): void {
    const far = R(0, 1) < 0.4;
    const pick = (...f: (() => void)[]): void => f[Math.floor(R(0, f.length - 1e-6))]!();
    const crows = (): void => add('crow', 'flock', far ? R(8, 18) : R(3, 8), { z: far ? R(80, 120) : R(28, 46) });
    const finches = (): void => add('finch', 'flock', R(7, 16), { z: R(14, 24), y: R(0.16, 0.4) });
    const doves = (): void => add('dove', 'flock', R(9, 22), { z: R(30, 55) });
    const gulls = (): void => (far ? add('gull', 'flock', R(4, 9), { z: R(60, 90) }) : add('gull', 'soar', R(2, 4), { z: R(26, 40), radius: R(7, 10), life: R(28, 40) }));
    const ravens = (): void => add('raven', 'soar', 2, { z: R(36, 60), radius: R(7, 11), life: R(30, 45) });
    const geese = (): void => add('goose', 'wedge', R(5, 11), { z: R(130, 190) });
    switch (s.placeTo) {
      case 'water': return pick(gulls, gulls, geese);
      case 'heights': return pick(ravens, ravens, crows);
      case 'city': return pick(doves, doves, crows);
      case 'forest': return pick(finches, doves, crows);
      default: return within(s.world, 'coast') ? pick(gulls, crows, finches) : pick(crows, finches, doves, geese);
    }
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
      const a = f.show * s.out * (1 - 0.8 * s.mix.fog) * (1 - 0.7 * s.spell);
      const z = f.birds[0]!.p[2];
      const far = f.kind === 'greatEagle' ? 0.62 : 1 - 0.55 * Math.min(1, z / 240);
      for (const b of f.birds) putBird(q, b, f.sp, a * far * 0.95);
      prog.use(d, {
        uEye: [eye.cx, eye.hy, eye.f, clouds ? clouds.h / clouds.k / s.geom.H : 0], uHide: f.kind === 'greatEagle' ? [200, 420] : [70, 170],
        uAir: [0, (f.kind === 'bat' ? 0.05 : 0.01) + (f.kind === 'bat' ? 0.16 : 0.035) * night], uEdge: edgeOf(s),
      }, [clouds?.tex ?? d.noise]);
      d.blend('over');
      q.draw();
    }
  }
}
