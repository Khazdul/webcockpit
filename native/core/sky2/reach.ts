// How far the game's text reaches to the right, by height: the sky keeps calm
// behind it (engine.ts), and what is placed at random finds a place beside
// it. It gives way to a new line at once and comes back slowly, and a line
// has some room above and below it, so that the edge is a soft slope and
// never the lines' own shape. Pure.

const N = 64;
/** Room above and below a line, px, before the slope begins. */
const ROOM = 104;
const LEAST = 14;
/** How wide a longer line's slope is, in heights of N. */
const BREATH = 11;
/** Seconds: giving way, coming back. */
const AWAY = 0.12;
const BACK = 3.5;
/** The soft edge begins and ends so far from the text, px (glsl.ts `text`). */
const EDGE = [14, 320] as const;
/** So far may that edge go from one picture to the next, px: a hundredth or two of the light at its steepest. */
const UNSEEN = 3;

export class Reach {
  /** What is so now, by height; 0: no text there. */
  readonly now = new Float32Array(N);
  private readonly to = new Float32Array(N);
  private height = 1;
  private first = true;
  moving = false;
  /** Pictures a second it needs, by how fast it goes; 0: it stands. */
  fps = 0;
  /** In a very wide window there is room for a wider edge: 0 to 1 (state.ts `clear`, glsl.ts `edge`). */
  clear = 0;

  /** The rows as they are drawn: y of the middle, x of the end, … logical px. */
  rows(v: ArrayLike<number>, H: number): void {
    const { to } = this;
    const [raw, own] = [new Float32Array(N), new Float32Array(N)];
    const put = (into: Float32Array, y: number, x: number, room: number): void => {
      for (let k = Math.max(0, Math.floor(((y - room) / H) * N)); k <= Math.min(N - 1, Math.floor(((y + room) / H) * N)); k++) into[k] = Math.max(into[k]!, x);
    };
    for (let i = 0; i + 1 < v.length; i += 2) {
      const [y, x] = [v[i]!, v[i + 1]!];
      if (x <= 0) continue;
      put(raw, y, x, ROOM);
      put(own, y, x, LEAST);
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
    if (this.first) this.now.set(to);
    this.first = false;
    this.moving = true;
  }
  step(dt: number, H: number): void {
    this.height = H;
    this.fps = 0;
    if (!this.moving) return;
    let [most, fast] = [0, 0];
    for (let i = 0; i < N; i++) {
      const d = this.to[i]! - this.now[i]!;
      this.now[i] = this.now[i]! + d * (1 - Math.exp(-dt / (d > 0 ? AWAY : BACK)));
      most = Math.max(most, Math.abs(d));
      fast = Math.max(fast, d > 0 ? d / AWAY : -d / BACK);
    }
    this.fps = fast / UNSEEN;
    if (most > 2) return;
    this.now.set(this.to);
    this.moving = false;
  }
  at(y: number): number {
    return this.now[Math.min(N - 1, Math.max(0, Math.floor((y / this.height) * N)))]!;
  }
  /** 1 behind the text, 0 well beside it. */
  k(x: number, y: number): number {
    const r = this.at(y);
    const u = Math.min(1, Math.max(0, (x - r - EDGE[0]) / (EDGE[1] - EDGE[0] + 494 * this.clear)));
    return r <= 0 ? 0 : 1 - u * u * u * (u * (u * 6 - 15) + 10);
  }
}
