// The map goes on a little when the hand lets go of it in the midst of a movement,
// and comes softly to rest: the farther the faster the hand was. All kinds of
// map, for it moves the view as the hand does. Pure.

/** THE strength: how long it goes on, s. It comes as far as the hand would have in that time. (0: it stops with the hand.) */
export const GLIDE_ON = 0.12;
/** A map that is being turned goes on by so much of that. */
const TURNED = 0.5;
/** The hand's speed is that of its last so many ms; at rest for so long it has let go of a map that lies still. */
const HAND = 75;
const HELD = 45;
/** CSS px/s: under the first it was laid down, not thrown; no throw is quicker than the last. */
const SLOW = [60, 220] as const;
const MOST = 1300;
/** So slow it has come to rest. */
const REST = 10;

/** The hand on the map: where it has been, by the times it was there (not by pictures). */
export class Hand {
  private readonly was: { t: number; x: number; y: number }[] = [];
  down(): void {
    this.was.length = 0;
  }
  at(t: number, x: number, y: number): void {
    this.was.push({ t, x, y });
    while (this.was.length > 2 && this.was[1]!.t < t - HAND) this.was.shift();
  }
  /** So long ago, at `t`, it was where it was seen last, ms (a mouse says so every few). */
  ago(t: number): number {
    return Math.min(16, Math.max(0, t - (this.was[this.was.length - 1]?.t ?? t)));
  }
  /** Its speed as it lets go at `t`, px/s. */
  speed(t: number): [number, number] {
    const last = this.was[this.was.length - 1];
    if (!last || t - last.t > HELD) return [0, 0];
    const first = this.was.find((p) => p.t >= t - HAND && p !== last) ?? this.was[this.was.length - 2];
    if (!first) return [0, 0];
    // (Two that come at once, after something held them up, are not a throw.)
    const s = Math.max(last.t - first.t, 12) / 1000;
    return [(last.x - first.x) / s, (last.y - first.y) / s];
  }
}

/** The speed that the map goes on with when the hand had this one. */
export function thrown(vx: number, vy: number): [number, number] {
  const v = Math.hypot(vx, vy);
  const t = Math.min(1, Math.max(0, (v - SLOW[0]) / (SLOW[1] - SLOW[0])));
  const k = v > 0 ? (MOST * Math.tanh(v / MOST) * t * t * (3 - 2 * t)) / v : 0;
  return [vx * k, vy * k];
}

export class Throw {
  private v: [number, number] = [0, 0];
  private gone: [number, number] = [0, 0];
  private t0 = 0;
  private time = 0;
  /** The view as this left it: when something else has moved it, that has it. */
  private view: unknown = null;
  private fresh = true;
  turns = false;
  on = false;
  /** The hand let go at `now` with this speed. */
  go(turns: boolean, vx: number, vy: number, now: number, view: unknown): boolean {
    this.v = thrown(vx, vy);
    this.time = GLIDE_ON * (turns ? TURNED : 1);
    [this.turns, this.t0, this.gone, this.view, this.fresh] = [turns, now, [0, 0], view, true];
    return (this.on = this.time > 0 && Math.hypot(...this.v) > REST);
  }
  stop(): void {
    this.on = false;
  }
  /** So many px on, for the picture that is seen at `now` and is begun `ahead` ms before; null: it is no longer on its way. The same way in the same time, however many pictures there are. */
  step(now: number, view: unknown, ahead = 0): [number, number] | null {
    if (!this.on) return null;
    // (The hand's last place was drawn so much too late as well: without this it would leap as it is let go.)
    if (this.fresh) this.t0 += ahead;
    this.fresh = false;
    if (view !== this.view) return this.stop(), null;
    const t = Math.max(0, (now - this.t0) / 1000);
    const slow = Math.exp(-t / this.time);
    if (Math.hypot(...this.v) * slow < REST) this.on = false;
    const to = this.v.map((v) => v * this.time * (1 - slow)) as [number, number];
    const by: [number, number] = [to[0] - this.gone[0], to[1] - this.gone[1]];
    this.gone = to;
    return by;
  }
  left(view: unknown): void {
    this.view = view;
  }
}
