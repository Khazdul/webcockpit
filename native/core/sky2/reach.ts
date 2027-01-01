// How far the game's text reaches to the right, by height: the sky and the land
// keep calm behind it (glsl.ts), and what is placed at random finds a place beside
// it. A line has some room above and below it, so that the edge is a soft slope and
// never the lines' own shape. Pure.
//
// Two edges come of it. The sky's and the land's own (`now`) gives way to a line at once, and
// comes back only when none has reached so far for a while: a text that grows and
// shrinks from line to line does not make it breathe. And the one for what the eye would miss, a bright star, the aurora, a
// cloud by itself (`calm`): that goes by the last minutes, comes slowly, and takes little (`held`), so nothing in the sky seems to blink while the
// text goes by. The moon does not go by the text at all. What is too bright behind a word is taken away there alone, under the lines (`under`).

const N = 64;
/** Room above and below a line, px, before the slope begins. */
const ROOM = 104;
const LEAST = 14;
/** How wide a longer line's slope is, in heights of N. */
const BREATH = 11;
/** Giving way, s. */
const AWAY = 0.2;
/** So long nothing may have reached there, s, before the edge comes back, and how slowly it does: the sky's and the land's; what is by itself. */
const NOW = { away: AWAY, hold: 15, back: 8 } as const;
const CALM = { away: 12, hold: 180, back: 60 } as const;
/** The dark under a line comes and goes like this, s: so slowly that the moon does not flicker where lines go by. (Until then its own light is
 *  low enough to read before: passes/heaven.ts QUIET.) */
const LINE = { away: 6.5, back: 12 } as const;
/** How finely it is kept: so many parts of the window's width, and lines at the most. */
export const ACROSS = 64, LINES = 128;
/** The soft edge begins and ends so far from the text, px; wider by the last in a very wide window (glsl.ts `text`). */
export const EDGE = [10, 210, 190] as const;
/** So far may that edge go from one picture to the next, px: a hundredth or two of the light at its steepest. */
const UNSEEN = 3;
/** The brightest that anything under a line of text comes near (linear light); engine.ts `calm`. */
export const UNDER_LINE = 0.05;
/** Under this part of what a place may have at the most, light is left as it is. */
export const KNEE = 0.6;
/** What the text takes at the most of a thing by itself, of its colour's numbers: half of its light is left. */
export const HELD = 0.73;

/** The furthest a line has reached at each height for the last `hold` seconds, in parts of it. */
class Furthest {
  private static readonly PARTS = 6;
  private readonly parts: Float32Array[] = [];
  private left = 0;
  readonly most = new Float32Array(N);
  /** It has forgotten all but what is so now. */
  still = false;

  constructor(private readonly hold: number) {}
  step(to: Float32Array, dt: number): void {
    this.left -= dt;
    if (!this.parts.length || this.left <= 0) {
      this.parts.unshift(new Float32Array(N));
      this.parts.length = Math.min(this.parts.length, Furthest.PARTS);
      this.left = this.hold / (Furthest.PARTS - 1);
    }
    const own = this.parts[0]!;
    this.still = true;
    for (let i = 0; i < N; i++) {
      own[i] = Math.max(own[i]!, to[i]!);
      this.most[i] = this.parts.reduce((m, p) => Math.max(m, p[i]!), 0);
      if (this.most[i]! > to[i]!) this.still = false;
    }
  }
}

export class Reach {
  /** What is so now, by height; 0: no text there. And for what is by itself in the sky. */
  readonly now = new Float32Array(N);
  readonly calm = new Float32Array(N);
  private readonly to = new Float32Array(N);
  /** How dark it is under the lines, line by line from the top (0 to 255); where the first begins and how high one is, px. */
  readonly under = new Uint8Array(ACROSS * LINES);
  readonly lines: [y: number, h: number] = [0, 18];
  /** `under` has changed since it was last read (engine.ts). */
  fresh = true;
  private readonly dark = new Float32Array(ACROSS * LINES);
  private readonly ends = new Float32Array(LINES);
  private wide = 1;
  private readonly lately = [new Furthest(NOW.hold), new Furthest(CALM.hold)] as const;
  private height = 1;
  private first = true;
  /** All of it is as the text is: nothing to do until that changes. */
  private rests = true;
  moving = false;
  /** Pictures a second it needs, by how fast it goes; 0: it stands. */
  fps = 0;
  /** In a very wide window there is room for a wider edge: 0 to 1 (state.ts `clear`, glsl.ts `text`). */
  clear = 0;

  /** The rows as they are drawn: y of the middle, x of the end, … logical px. */
  rows(v: ArrayLike<number>, H: number, W = 1e4, line = 18): void {
    const { to } = this;
    this.lines[1] = Math.max(line, H / (LINES - 2));
    this.lines[0] = v.length ? ((v[0]! - this.lines[1] / 2) % this.lines[1]) - this.lines[1] : 0;
    this.ends.fill(0);
    this.wide = W;
    const [raw, own] = [new Float32Array(N), new Float32Array(N)];
    const put = (into: Float32Array, y: number, x: number, room: number): void => {
      for (let k = Math.max(0, Math.floor(((y - room) / H) * N)); k <= Math.min(N - 1, Math.floor(((y + room) / H) * N)); k++) into[k] = Math.max(into[k]!, x);
    };
    for (let i = 0; i + 1 < v.length; i += 2) {
      const [y, x] = [v[i]!, v[i + 1]!];
      if (x <= 0) continue;
      put(raw, y, x, ROOM);
      put(own, y, x, LEAST);
      const n = Math.floor((y - this.lines[0]) / this.lines[1]);
      if (n >= 0 && n < LINES) this.ends[n] = Math.max(this.ends[n]!, x);
    }
    // The slope from a longer line to shorter ones: never under what a line needs.
    const usual = [...raw].filter((x) => x > 0).sort((a, b) => a - b);
    const mid = usual[Math.floor(usual.length * 0.4)] ?? 0;
    for (let i = 0; i < N; i++) {
      let [s, w, far] = [0, 0, 0];
      for (let k = -9; k <= 9; k++) {
        const q = Math.exp((-k * k) / 18);
        s += q * Math.min(mid, raw[Math.min(N - 1, Math.max(0, i + k))]!);
        w += q;
      }
      // What reaches further than most dims a wide place about it, as softly as a breath: a narrow slope is a slanting shadow in a clear sky.
      for (let k = 0; k < N; k++) if (own[k]! > mid) far = Math.max(far, mid + (own[k]! - mid) * Math.exp(-((k - i) ** 2) / (2 * (BREATH * (1 + this.clear)) ** 2)));
      to[i] = Math.max(own[i]!, s / w, far);
    }
    if (this.first) this.now.set(to), this.calm.set(to), this.lie(Infinity);
    this.first = this.rests = false;
  }
  step(dt: number, H: number): void {
    this.height = H;
    this.lie(dt);
    this.fps = 0;
    this.moving = false;
    if (this.rests) return;
    const [quick, slow] = this.lately;
    quick.step(this.to, dt);
    slow.step(this.to, dt);
    const fast = Math.max(this.go(this.now, quick.most, NOW, dt), this.go(this.calm, slow.most, CALM, dt));
    this.moving = fast > 0;
    this.fps = fast / UNSEEN;
    this.rests = !this.moving && quick.still && slow.still;
  }
  /** (No picture is asked for: what is so bright that it matters moves by itself, and is drawn often.) */
  private lie(dt: number): void {
    const [come, go] = [LINE.away, LINE.back].map((t) => 1 - Math.exp(-dt / t)) as [number, number], { dark, under } = this;
    for (let n = 0, at = 0; n < LINES; n++) {
      // (A little further than the last letter.)
      const to = this.ends[n]! > 0 ? ((this.ends[n]! + 12) / this.wide) * ACROSS : 0;
      for (let i = 0; i < ACROSS; i++, at++) {
        const d = i < to ? 1 : 0, was = dark[at]!;
        if (was === d) continue;
        dark[at] = Math.abs(d - was) < 0.004 ? d : was + (d - was) * (d > was ? come : go);
        const v = Math.round(255 * dark[at]!);
        if (v !== under[at]) [under[at], this.fresh] = [v, true];
      }
    }
  }
  /** One step of an edge to where it shall be; gives how fast it went, px a second. */
  private go(edge: Float32Array, to: Float32Array, { away, back }: { away: number; back: number }, dt: number): number {
    let [most, fast] = [0, 0];
    for (let i = 0; i < N; i++) {
      const d = to[i]! - edge[i]!;
      edge[i] = edge[i]! + d * (1 - Math.exp(-dt / (d > 0 ? away : back)));
      most = Math.max(most, Math.abs(d));
      fast = Math.max(fast, d > 0 ? d / away : -d / back);
    }
    if (most > 2) return fast;
    edge.set(to);
    return 0;
  }
  at(y: number): number {
    return this.now[Math.min(N - 1, Math.max(0, Math.floor((y / this.height) * N)))]!;
  }
  /** As `at`, for what is by itself; even from one height to the next, for the moon goes over them. */
  far(y: number): number {
    const v = Math.min(N - 1, Math.max(0, (y / this.height) * N - 0.5)), i = Math.floor(v);
    return this.calm[i]! + (this.calm[Math.min(N - 1, i + 1)]! - this.calm[i]!) * (v - i);
  }
  /** 1 behind the text, 0 well beside it. */
  k(x: number, y: number, r = this.at(y)): number {
    const u = Math.min(1, Math.max(0, (x - r - EDGE[0]) / (EDGE[1] - EDGE[0] + EDGE[2] * this.clear)));
    return r <= 0 ? 0 : 1 - u * u * (3 - 2 * u);
  }
}
