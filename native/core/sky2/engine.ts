// The app's own sky, drawn by the graphics card (notes/lab/ground-sky.md): the
// web engine's messages (src/weather/protocol.ts) and the place, a state that
// is eased (state.ts), and an ordered list of passes that draw it into two
// pictures, one behind the text and one over the panes. core/sky.ts runs it
// in the weather's thread and hands the pictures to the window.

import type { Geometry, MainToWorker, WeatherState } from '../../../src/weather/protocol';
import { ALL_CATEGORIES, type Categories, type WeatherEvent } from '../../../src/weather/protocol';
import { type Look } from '../place-look';
import { type Blend, Program, type Target, blend, forget, free, full, gl, prepare, prepared, target } from './gl';
import { makeNoises } from './noise';
import { type Draw, FAST, type Name, type Pass, SLOW, STILL } from './pass';
import { fewPasses, passes } from './passes';
import { SkyState } from './state';
import type { LifeWord } from './life/plan';
import type { World } from './life/world';

export interface SkyHost {
  /** The two framebuffers of the next picture, at these sizes. */
  begin(w: number, h: number, fw: number, fh: number): readonly [WebGLFramebuffer, WebGLFramebuffer];
  /** The computer is on mains. */
  mains(): boolean;
  /** How far the text reaches on each row (y, x, …), logical px; null: no news. */
  reach?(): ArrayLike<number> | null;
  error(where: string, e: unknown): void;
  /** Unix ms. */
  date?(): number;
}
export interface Begin {
  geom: Geometry;
  cats: Categories;
  state: WeatherState;
  place?: PlaceSaid;
  world?: World;
  /** Nothing of it is to be seen (`Gone`). */
  gone?: boolean;
  /** Only what befalls the character (`Bare`). */
  bare?: boolean;
  /** Device px a logical px. */
  scale: number;
}
export type ToEngine = Exclude<MainToWorker, { t: 'init' }> | PlaceSaid | ToLife | Gone | Bare;
/** The weather behind the text goes, and what befalls the character stays; or it comes back. */
export type Bare = { t: 'bare'; on: boolean };
/** The connection is lost, or there again: all of the sky fades to the plain page, or comes back. */
export type Gone = { t: 'gone'; on: boolean };
/** Where the character is, settled (core/weather.ts); `jump`: at once, for a try. */
export type PlaceSaid = { t: 'place'; look: Look; jump?: boolean };
/** What the living things want to know (life/): where and when it is, that the text moves, and what is asked for by name. */
export type ToLife = { t: 'world'; world: World } | { t: 'text'; lines: number } | { t: 'words'; at: number[] } | { t: 'life'; word: LifeWord };

/** Nothing moves and nothing is to be seen: it looks again so often, ms. */
const IDLE_MS = 250;
/** And so often where only a message can change that: under a roof. */
const QUIET_MS = 5000;
/** The screen's clock and this one's differ by so much: a picture may come so early. */
const EARLY_MS = 12;
/** From all of the sky to none of it, s. */
const GONE_S = 1.5;
/** The longest step, s. */
const DT = 0.25;
/** Without the keys; on the battery. */
const AWAY_FPS = 12;
const BATTERY_FPS = 24;
/** On mains, on the battery; and no lower than this when the card is slow. */
const BATTERY_Q = 0.6;
const LEAST_Q = 0.35;
/** A picture may take the card so long, ms: over it the quality goes down. */
const BUSY_MS = 13;

/** The shaders' clock starts anew after so long, s: what moves jumps then, once in a whole day of drawing. (A float still has it to 1/128 s.) */
const DAY = 86400;

/** The brightest that anything behind the game's text comes near (linear light). sky-sheet.mjs holds all to it. */
const BEHIND_TEXT = 0.012;

export class Sky2 {
  readonly s: SkyState;
  private list: Pass[];
  /** Only the passes that are drawn under a roof are made: the others are when the weather comes on. */
  private few = false;
  private readonly d: Draw;
  private readonly own = new Map<string, Target>();
  private readonly mask: Program;
  private readonly whole: Program;
  private readonly calm: Program;
  private readonly spare: Program;
  private readonly thin: Program;
  /** When each picture was last asked for (`Draw.no`). */
  private readonly asked = new Map<string, number>();
  private wants = new Map<Pass, number>();
  private focused = true;
  private visible = true;
  private last = -1;
  private lastDrawn = -1;
  private still = NaN;
  private laid = -1;
  private mains = true;
  private mainsAt = -Infinity;
  /** What the card has taken lately, ms, and what that has done to the quality (1: nothing). */
  private took = 0;
  private slow = 1;
  /** Over the panes nothing was drawn last; and nothing at all. */
  frontEmpty = true;
  empty = true;
  private readonly bad = new Set<string>();
  /** How much of it all is seen, and whether it is on its way out or in. */
  private veil = 1;
  private gone = false;

  constructor(private readonly host: SkyHost, m: Begin, list?: Pass[]) {
    this.s = new SkyState(m.state, m.cats, m.geom, host.date);
    if (m.bare) [this.s.bare, this.s.roof] = [true, 1];
    if (m.place) this.s.go(m.place.look, true);
    if (m.world) this.s.world = m.world;
    if (m.gone) [this.gone, this.veil] = [true, 0];
    this.scale = m.scale;
    const g = gl();
    this.own.set('', target(1, 1, 1));
    this.d = {
      ...makeNoises(),
      s: this.s, no: 0, to: this.own.get('')!, left: {}, values: {} as Draw['values'],
      picture: (name, k, h = 1) => {
        const { W, H } = this.s.geom;
        const [w, hh] = [Math.max(1, Math.ceil(W * k)), Math.max(1, Math.ceil(H * h * k))];
        const had = this.own.get(name);
        this.asked.set(name, this.d.no);
        if (had && had.w === w && had.h === hh) return had;
        free(had ?? null);
        const t = target(w, hh, k);
        this.own.set(name, t);
        return t;
      },
      into: (t, clear) => {
        this.d.to = t;
        g.bindFramebuffer(g.FRAMEBUFFER, t.fbo);
        g.viewport(0, 0, t.w, t.h);
        if (!clear) return;
        g.disable(g.SCISSOR_TEST);
        g.clearColor(0, 0, 0, 0);
        g.clear(g.COLOR_BUFFER_BIT);
      },
      blend: (b: Blend) => blend(b),
      show: (t, k) => {
        this.whole.use(this.d, { uK: k }, [t.tex]);
        full(this.d.to);
      },
    };
    // The rows of the prompt and the input stay as they are (protocol `protect`).
    this.mask = new Program('mask', 'uniform vec2 uFade; void main() { float a = sat((P.y - uFade.x) / max(uFade.y - uFade.x, 1.0)); o = vec4(0.0, 0.0, 0.0, a); }');
    this.calm = new Program('calm behind the text', `
uniform sampler2D uAll; uniform float uMost;
uniform vec2 uDrain;   // how far the world has drained away, the heart's beat
void main() {
  vec4 c = texelFetch(uAll, ivec2(gl_FragCoord.xy), 0);
  if (uDrain.x > 0.002) {
    // Bleeding out: the colours go first, then the light, and red comes in from the edges with every beat.
    float d = uDrain.x; vec2 u = P / uSize * 2.0 - 1.0;
    vec3 grey = luma(c.rgb) * vec3(0.60, 0.47, 0.46) * (1.0 - 0.26 * d);
    c.rgb = mix(c.rgb, grey, min(1.0, d * 1.25));
    float n = noise(P * 0.00062 + vec2(uTime * 0.007, -uTime * 0.004)).r - 0.5, v = noise(u * vec2(0.42, 0.30) + n * 0.10).b;
    float r = length(u * vec2(0.94, 1.0)) + n * 0.42 + (v - 0.5) * 0.22;
    float w = smoothstep(1.02 - 0.34 * d - 0.20 * uDrain.y * d, 1.60, r);
    float b = sat(w * (0.55 + 0.45 * uDrain.y) * 1.25 + 0.10 * uDrain.y * d) * min(1.0, d * 1.3);
    vec3 red = mix(vec3(0.20, 0.004, 0.012), vec3(0.62, 0.035, 0.03), sat(w * (0.35 + 0.75 * uDrain.y) + (v - 0.5) * 0.5));
    c = vec4(mix(c.rgb, red, b), c.a + (1.0 - c.a) * b);
  }
  float k = text(P);
  if (k > 0.0) {
    vec3 s = pow(c.rgb, vec3(2.2)); float l = luma(s);
    // Dark places stay, bright ones come down to one and the same dim light: nothing in it to read.
    float m = pow(uMost / (l + uMost), 1.0 / 2.2);
    c *= mix(1.0, m, k) * (1.0 - uClear * k);
  }
  o = c;
}`, undefined, ['uAll']);
    this.spare = new Program('spare the text', 'void main() { o = vec4(0.0, 0.0, 0.0, 0.8 * text(P)); }');
    this.thin = new Program('less of all', 'uniform float uK; void main() { o = vec4(0.0, 0.0, 0.0, uK); }');
    this.whole = new Program('whole', 'uniform sampler2D uPic; uniform float uK; void main() { o = textureLod(uPic, P / uSize, 0.0) * uK; }', undefined, ['uPic']);
    forget();
    this.few = !list && !!m.bare;
    this.list = list ?? (m.bare ? fewPasses() : passes());
  }
  private scale: number;

  handle(m: ToEngine): void {
    const { s } = this;
    switch (m.t) {
      case 'state': {
        const ch = s.set(m.s, m.instant, !!m.settle);
        if (ch) this.tell('position', ch);
        if (m.instant) this.tell('jump');
        break;
      }
      case 'event':
        s.event(m.name, m.data);
        this.tell(m.name, m.data);
        break;
      case 'geom':
        s.lay(m.g);
        break;
      case 'cats':
        s.director.cats = { ...ALL_CATEGORIES, ...m.cats };
        break;
      case 'speed':
        s.director.speed = m.speed;
        break;
      case 'visible':
        this.visible = m.on;
        break;
      case 'focus':
        this.focused = m.on;
        break;
      case 'place':
        s.go(m.look, m.jump);
        if (m.jump) this.tell('jump');
        break;
      case 'gone':
        this.gone = m.on;
        break;
      case 'bare':
        s.bare = m.on;
        if (!m.on && this.few) {
          // (What has begun of the character's goes on.)
          this.list = passes().map((p) => this.list.find((q) => q.id === p.id) ?? p);
          [this.few, this.laid] = [false, -1];
        }
        break;
      case 'world':
        s.world = m.world;
        return;
      case 'words':
        s.words = m.at;
        return;
      case 'text':
        return this.tell('text', m.lines);
      case 'life':
        this.tell(m.word);
        break;
      default:
        return;
    }
    this.still = NaN;
  }
  private tell(name: Name, data?: unknown): void {
    this.each('event', (p) => p.event?.(this.s, name, data));
  }
  private each(what: string, f: (p: Pass) => void): void {
    for (const p of this.list) {
      try {
        f(p);
      } catch (e) {
        // (Once a pass, not at every picture.)
        const at = `${p.id} ${what}`;
        if (!this.bad.has(at)) this.host.error(at, e);
        this.bad.add(at);
      }
    }
  }

  /** After a picture, or where there was none: what is seldom seen is made ready, a little at a time (gl.ts `Later`). */
  prepare(now: () => number, drew: boolean): void {
    if (prepared() || (drew && Math.max(0, ...this.wants.values()) > SLOW && this.d.no % 3)) return;
    prepare(now, 4);
  }

  /** One step to `now` ms, without a picture. */
  step(now: number): void {
    const { s } = this;
    const dt = this.last < 0 ? 0 : Math.min(DT, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.laid !== s.laid) {
      this.laid = s.laid;
      this.each('lay', (p) => p.lay?.(s));
    }
    const reach = this.host.reach?.();
    if (reach) (s.reach.clear = s.clear), s.reach.rows(reach, s.geom.H);
    s.step(now, dt);
    this.veil = this.gone ? Math.max(0, this.veil - dt / GONE_S) : Math.min(1, this.veil + dt / GONE_S);
    this.each('step', (p) => {
      p.step?.(s, dt);
      this.wants.set(p, s.roof === 1 && !p.inside ? 0 : p.wants(s));
    });
  }

  /** One step and, when there is something new to see, its picture. Gives when it wants to be asked again (ms) and whether it drew. */
  frame(now: number): { wait: number; drew: boolean } {
    if (!this.visible) return { wait: IDLE_MS, drew: false };
    if (now - this.mainsAt > 5000) [this.mains, this.mainsAt] = [this.host.mains(), now];
    const { s } = this;
    s.quality = (this.mains ? 1 : BATTERY_Q) * this.slow;
    this.step(now);
    if (!this.veil) {
      if (this.empty) return { wait: IDLE_MS, drew: false };
      this.draw(0);
      return { wait: IDLE_MS, drew: true };
    }
    const fps = Math.max(0, ...this.wants.values());
    // (Under a roof with nothing the matter there is nothing to see, whatever the sky outside does.)
    if (s.roof === 1 && fps === 0 && this.empty) return { wait: prepared() ? QUIET_MS : 60, drew: false };
    // (A change on its way is seen in every step of it, whoever it is for.)
    const fading = this.veil !== (this.gone ? 0 : 1) || (s.roof > 0 && s.roof < 1);
    const moving = fading || (s.roof < 1 && s.director.moving(undefined, !!s.director.turn));
    let need = fps <= STILL && moving ? FAST : fps;
    // (Text that comes while the sky stands still: it gives way at once.)
    if (fading) need = FAST;
    if (s.reach.moving) need = Math.max(need, Math.min(SLOW, Math.max(2, s.reach.fps)));
    const still = s.still();
    if ((need <= STILL && still === this.still) || (fps === 0 && !moving && this.empty)) {
      this.still = still;
      return { wait: prepared() ? IDLE_MS : 60, drew: false };
    }
    need = Math.min(need, this.focused ? (this.mains ? 60 : BATTERY_FPS) : AWAY_FPS);
    // (It was woken before its time, as by each line of the game's text: what moves goes on when its time comes. It looks round meanwhile.)
    const left = need > STILL ? this.lastDrawn + 1000 / need - now : 0;
    if (still === this.still && !fading && this.lastDrawn <= now && left > EARLY_MS) return { wait: Math.min(IDLE_MS, left), drew: false };
    this.still = still;
    this.draw(fps);
    this.lastDrawn = now;
    return { wait: need <= STILL ? IDLE_MS : Math.min(IDLE_MS, 1000 / need), drew: true };
  }
  /** What the last picture took, ms, with the card's part (core/sky.ts measures it). */
  spent(ms: number): void {
    this.took += (ms - this.took) * 0.08;
    if (this.took > BUSY_MS) this.slow = Math.max(LEAST_Q / (this.mains ? 1 : BATTERY_Q), this.slow - 0.02);
    else if (this.took < BUSY_MS * 0.6) this.slow = Math.min(1, this.slow + 0.002);
  }

  draw(fps = 1): void {
    const { s, d, host } = this;
    const { W, H, protect } = s.geom;
    const g = gl();
    const fine = s.quality > 0.8 ? this.scale : 1;
    const [w, h, fw, fh] = [W, H, W * fine, H * fine].map((v) => Math.max(1, Math.round(v))) as [number, number, number, number];
    const [bf, ff] = host.begin(w, h, fw, fh);
    const back: Target = { tex: 0 as unknown as WebGLTexture, fbo: bf, w, h, k: w / W };
    const front: Target = { ...back, fbo: ff, w: fw, h: fh, k: fw / W };
    g.disable(g.SCISSOR_TEST);
    d.no++;
    d.left = {};
    d.values = {
      uSize: [W, H], uTime: s.T % DAY, uBand: s.band, uClear: (s.reach.clear = s.clear), uText: [s.geom.out.x + 82 * s.geom.cell.w, s.geom.out.x + s.geom.out.w],
      uLight: [s.light.x, s.light.y, s.light.k], uLightCol: s.light.color, uAmbient: s.ambient,
      uWind: [s.wind.v, s.wind.gust, s.wind.far], uFlash: [s.flash.x, s.flash.y, s.flash.k], 'uReach[0]': s.reach.now, uDark: s.spell,
    };
    const on = (p: Pass): boolean => fps > 0 && (this.wants.get(p) ?? 0) > 0;
    d.to = back;
    this.each('before', (p) => on(p) && p.before?.(d));
    // All of it first in a picture of its own: behind the text no place of it may be bright, whoever drew it.
    const all = d.picture('all', 1);
    d.into(all, true);
    const { roof } = s;
    // (On the way in or out: all that comes before what befalls the character.)
    const last = this.list.filter((p) => p.inside).at(-1);
    const under = (p: Pass): void => void (p === last && roof > 0 && roof < 1 && this.less(roof));
    this.each('back', (p) => {
      under(p);
      if (on(p) && p.back) d.blend('over'), p.back(d), d.to !== all && d.into(all);
    });
    d.into(back);
    d.blend('none');
    this.calm.use(d, { uMost: BEHIND_TEXT, uDrain: [s.drain, s.beat] }, [all.tex]);
    full(back);
    this.fade(back, protect);
    d.into(front, true);
    this.frontEmpty = true;
    this.each('front', (p) => {
      if (!this.frontEmpty) under(p);
      if (!on(p) || !p.front) return;
      d.blend('over');
      if (p.front(d) !== false) this.frontEmpty = false;
      if (d.to !== front) d.into(front);
    });
    if (!this.frontEmpty) {
      this.fade(front, protect);
      // And what comes before the panes hides no word.
      d.blend('cut');
      this.spare.use(d);
      full(front);
    }
    if (this.veil < 1) for (const to of this.frontEmpty ? [back] : [back, front]) {
      d.into(to);
      this.less(1 - this.veil);
    }
    d.blend('over');
    this.empty = fps === 0;
    if (d.no % 200 === 0) for (const [name, no] of this.asked) if (d.no - no > 200) free(this.own.get(name) ?? null), this.own.delete(name), this.asked.delete(name);
  }
  /** What is drawn so far is thinned by `k`. */
  private less(k: number): void {
    this.d.blend('cut');
    this.thin.use(this.d, { uK: k });
    full(this.d.to);
  }
  private fade(to: Target, p: Geometry['protect']): void {
    const { d } = this;
    const { W, H } = this.s.geom;
    d.to = to;
    d.blend('cut');
    this.mask.use(d, { uFade: [p.fadeTop, p.solidTop] });
    full(to, [0, p.fadeTop, W, H - p.fadeTop]);
  }
}
