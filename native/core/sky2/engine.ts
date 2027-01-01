// The app's own sky, drawn by the graphics card (notes/lab/ground-sky.md): the
// web engine's messages (src/weather/protocol.ts) and the place, a state that
// is eased (state.ts), and an ordered list of passes that draw it into two
// pictures, one behind the text and one over the panes. core/sky.ts runs it
// in the weather's thread and hands the pictures to the window.

import type { Geometry, MainToWorker, WeatherState } from '../../../src/weather/protocol';
import { ALL_CATEGORIES, type Categories } from '../../../src/weather/protocol';
import { type Look, isInside } from '../place-look';
import { type Blend, Kept, Program, type Target, blend, free, full, gl, prepare, prepared, target, texture, fill } from './gl';
import { makeNoises } from './noise';
import { type Draw, FALL, FAST, type Name, type Pass, SLOW, STILL } from './pass';
import { Layers } from './passes';
import { ALL_SHOWN, type Shows, anyShown, sameShown } from './shows';
import { Pace } from './pace';
import { ACROSS, KNEE, LINES, UNDER_LINE } from './reach';
import { SkyState } from './state';
import { clamp } from '../../../src/weather/worker/env';
import type { LifeWord } from './plan';
import type { World } from './world';

export interface SkyHost {
  /** The two framebuffers of the next picture, at these sizes. */
  begin(w: number, h: number, fw: number, fh: number): readonly [WebGLFramebuffer, WebGLFramebuffer];
  /** The computer is on mains. */
  mains(): boolean;
  /** How far the text reaches on each row (y, x, …), logical px; null: no news. */
  reach?(): ArrayLike<number> | null;
  /** The window shows its picture once more: only two that follow each other tell when the screen has its own (pace.ts). */
  again?(): void;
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
  /** The switches (`Shown`); without: all on. */
  shows?: Readonly<Shows>;
  /** Device px a logical px. */
  scale: number;
}
export type ToEngine = Exclude<MainToWorker, { t: 'init' }> | PlaceSaid | ToLife | Gone | Shown | Tested;
/** `#weather test`: `only` what is asked for comes; all of it is held still; all that has begun runs out at once (`clean`). */
export type Tested = { t: 'only'; on: boolean } | { t: 'hold'; on: boolean } | { t: 'clean' };
/** The switches have changed: what goes fades out and what comes fades in; `now`: comes at once, for a try. */
export type Shown = { t: 'shows'; on: Readonly<Shows>; now?: boolean };
/** The connection is lost, or there again: all of the sky fades to the plain page, or comes back. */
export type Gone = { t: 'gone'; on: boolean };
/** Where the character is, settled (core/weather.ts); `jump`: at once, for a try. */
export type PlaceSaid = { t: 'place'; look: Look; jump?: boolean };
/** What the living things want to know (planner.ts): where and when it is, that the text moves, and what is asked for by name. */
export type ToLife = { t: 'world'; world: World } | { t: 'text'; lines: number } | { t: 'words'; at: number[] } | { t: 'life'; word: LifeWord };

/** Nothing moves and nothing is to be seen: it looks again so often, ms. */
const IDLE_MS = 250;
/** While it is made. */
const MAKING_MS = 16;
/** And so often where only a message can change that: under a roof. */
const QUIET_MS = 5000;
/** From all of the sky to none of it, s. */
const GONE_S = 1.5;
/** The same where only some of the switches change: out this fast, and in as above. */
const TURN_S = 0.5;
/** A sky whose clouds are not yet made waits for them so long at the most, s: it comes up whole, not first the blue and then they. */
const MAKING_S = 6;
/** The longest step, s. */
const DT = 0.25;
/** Without the keys; on the battery (24 lay on a screen of 60 for two and three of its pictures by turns: what fell went by jerks). */
const AWAY_FPS = 12;
const BATTERY_FPS = 30;
/** On mains, on the battery; and no lower than this when the card is slow. */
const BATTERY_Q = 0.6;
const LEAST_Q = 0.35;
/** A picture may take the card so long, ms: over it the quality goes down. */
const BUSY_MS = 13;

/** After a slow time the quality comes back by so much a picture; each time it proved too much that is this many times less. */
const BACK = 0.002;
const WARIER = 4;
/** But never slower than this (some minutes for all of it): one bad evening hour is not to leave the sky coarse until morning. */
const LEAST_BACK = BACK / 16;

/**
 * The quality in three steps, 1, 0.6 (the battery's) and LEAST_Q, from what the card can do now (`q`) and the step it has: pictures are
 * made as large as it says, and one that followed `q` was made anew at each picture while the card was a little slow: clouds and rays shook.
 */
export function stepped(q: number, had: number): number {
  if (q < 0.45) return LEAST_Q;
  if (q > 0.95) return 1;
  return had < 0.5 ? (q > 0.57 ? BATTERY_Q : LEAST_Q) : q < 0.7 ? BATTERY_Q : had;
}

/** `clean`: so far ahead, in such steps, s: longer than anything that lives a while. */
const CLEAN_S = 90;

/** The shaders' clock starts anew after so long, s: what moves jumps then, once in a whole day of drawing. (A float still has it to 1/128 s.) */
const DAY = 86400;

export class Sky2 {
  readonly s: SkyState;
  private list: Pass[];
  private readonly layers = new Layers();
  /** What the switches say, while what was shown before fades (`s.shows`: what is drawn). */
  private next: Readonly<Shows> | null = null;
  /** The same where the weather is on before and after: scenery and life go and come by themselves, the sky stays. */
  private beside: Readonly<Shows> | null = null;
  private readonly d: Draw;
  private readonly own = new Map<string, Target>();
  private readonly mask: Program;
  private readonly whole: Program;
  private readonly calm: Program;
  /** `Reach.under`, for it. */
  private readonly lying: WebGLTexture;
  private readonly spare: Program;
  private readonly thin: Program;
  /** When each picture was last asked for (`Draw.no`). */
  private readonly asked = new Map<string, number>();
  private wants = new Map<Pass, number>();
  private focused = true;
  private visible = true;
  private last = -1;
  private lastDrawn = -1;
  /** In time with the screen: when a picture begins, and when it will be seen, which is the time it is drawn for. */
  readonly pace = new Pace(() => this.host.again?.());
  private readonly beat = this.pace.beat;
  /** When the last one began, the window's ms; and all of it was drawn, not only what falls. */
  private begun = -Infinity;
  private entire = true;
  /** What lies behind all that falls: when it was drawn, for which state, how large and up to which pass; and what it left. */
  private readonly under = { at: -Infinity, still: NaN, of: '', left: {} as Draw['left'] };
  private still = NaN;
  private laid = -1;
  private mains = true;
  private mainsAt = -Infinity;
  /** What the card has taken lately, ms, and what that has done to the quality (1: nothing). */
  private took = 0;
  private slow = 1;
  private back = BACK;
  /** Over the panes nothing was drawn last; and nothing at all. */
  frontEmpty = true;
  empty = true;
  private readonly bad = new Set<string>();
  /** How much of it all is seen, and whether it is on its way out or in. */
  private veil = 1;
  private gone = false;
  /** So long it still waits for what is made for it, s; 0: it does not. */
  private opening = 0;
  /** Held still since (the clock's ms), and how far this engine's clock is from the window's: behind for what was held, ahead for what was run out. */
  private held: number | null = null;
  private ahead = 0;
  private clock = 0;

  /** `kept`: what it has on the card. Whoever makes an engine frees that when it is done with it. */
  constructor(private readonly host: SkyHost, m: Begin, list?: Pass[], private readonly kept = new Kept()) {
    kept.use();
    this.s = new SkyState(m.state, m.cats, m.geom, host.date);
    this.s.shows = m.shows ?? ALL_SHOWN;
    if (!anyShown(this.s.shows)) [this.s.bare, this.s.roof] = [true, 1];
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
uniform sampler2D uAll;
uniform vec2 uDrain;   // how far the world has drained away, the heart's beat
uniform sampler2D uUnder; // how dark it is under the lines (reach.ts)
uniform vec2 uLines;   // where the first of them begins, and how high one is
// Under a line's letters all of that, half way to the next one less, unless there is one too.
float lines(vec2 p) { vec2 q = vec2(p.x / uSize.x, (p.y - uLines.x) / uLines.y / ${LINES}.0), h = vec2(0.0, 0.3 / ${LINES}.0); return max(textureLod(uUnder, q - h, 0.0).r, textureLod(uUnder, q + h, 0.0).r); }
void main() {
  vec4 c = texelFetch(uAll, ivec2(gl_FragCoord.xy), 0);
  if (uDrain.x > 0.002) {
    // Bleeding out: the colours go, then the light, evenly from the edges in.
    float d = uDrain.x; vec2 u = P / uSize * 2.0 - 1.0;
    c.rgb = mix(c.rgb, luma(c.rgb) * vec3(0.63), min(1.0, d * 1.9));
    c.rgb *= 1.0 - d * (0.26 + 0.60 * smoothstep(0.10, 1.30, length(u * vec2(0.94, 1.0))) + 0.14 * uDrain.y);
  }
  float k = lines(P);
  if (k > 0.0) {
    // Under the letters dark places stay as they are, and bright ones, the moon above all, come down to one and the same dim light.
    float l = luma(pow(c.rgb, vec3(2.2))), m = ${(UNDER_LINE).toFixed(4)} / mix(${UNDER_LINE.toFixed(4)}, 1.0, k), low = ${KNEE.toFixed(2)} * m;
    if (l > low) c *= pow((m - (m - low) * exp((low - l) / (m - low))) / l, 1.0 / 2.2);
  }
  o = c;
}`, undefined, ['uAll', 'uUnder']);
    this.lying = texture(ACROSS, LINES, { format: 'r' });
    this.spare = new Program('spare the text', 'void main() { o = vec4(0.0, 0.0, 0.0, 0.8 * text(P)); }');
    this.thin = new Program('less of all', 'uniform float uK; void main() { o = vec4(0.0, 0.0, 0.0, uK); }');
    this.whole = new Program('whole', 'uniform sampler2D uPic; uniform float uK; void main() { o = textureLod(uPic, P / uSize, 0.0) * uK; }', undefined, ['uPic']);
    this.list = list ?? this.layers.of(this.s.shows);
    this.open();
  }
  private scale: number;

  /** It is done with: nothing of it stays on the card, and it is not to be asked for a picture again. */
  dispose(): void {
    this.kept.free();
  }

  handle(m: ToEngine): void {
    this.kept.use();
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
      case 'only':
        s.only = m.on;
        return;
      case 'hold':
        if (m.on) this.held ??= this.clock;
        else if (this.held !== null) [this.ahead, this.held] = [this.ahead + this.held - this.clock, null];
        return;
      case 'clean':
        this.tell('thaw');
        for (let t = 0; t < CLEAN_S; t += DT) this.step((this.last < 0 ? this.clock + this.ahead : this.last) + DT * 1000);
        this.ahead += CLEAN_S * 1000;
        this.tell('jump');
        break;
      case 'shows':
        this.turn(m.on, !!m.now);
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
    this.kept.use();
    if (prepared() || (drew && Math.max(0, ...this.wants.values()) > SLOW && this.d.no % (Math.max(...this.wants.values()) > FAST ? 6 : 3))) return;
    prepare(now, 4);
  }

  /** The switches: what goes has faded before it is taken away (`turned`). */
  private turn(to: Readonly<Shows>, now: boolean): void {
    const { s } = this;
    // (The sky stays: what goes or comes beside it does so by itself.)
    if (!now && s.shows.weather && to.weather && !this.next && s.roof < 1 && this.veil) {
      this.beside = to;
      return this.besides(0);
    }
    this.beside = null;
    s.lands = s.lives = 1;
    this.next = to;
    s.bare = !!this.opening || !anyShown(to);
    if (now && !s.bare) this.change();
    else this.turned();
  }
  private besides(dt: number): void {
    const { s, beside: to } = this;
    if (!to) return;
    const had = s.shows;
    const shown: Shows = { weather: true, scenery: to.scenery || (had.scenery && s.lands > 0), life: to.life || (had.life && s.lives > 0) };
    if (!sameShown(shown, had)) {
      if (!had.scenery) s.lands = 0;
      if (!had.life) s.lives = 0;
      this.next = shown;
      this.change();
    }
    const go = (k: number, on: boolean): number => clamp(k + (on ? dt : -dt) / GONE_S, 0, 1);
    [s.lands, s.lives] = [go(s.lands, to.scenery), go(s.lives, to.life)];
    if (sameShown(shown, to) && (!to.scenery || s.lands === 1) && (!to.life || s.lives === 1)) [this.beside, s.lands, s.lives] = [null, 1, 1];
  }
  private turned(): void {
    const { s, next } = this;
    if (!next) return;
    // (All of it goes and comes as at a door: `roof`. Where nothing is seen it is done at once.)
    if (sameShown(next, s.shows) || s.roof === 1 || !this.veil || (!s.bare && !anyShown(s.shows))) this.change();
  }
  /** A sky that begins, or begins anew, with nothing of it seen: it waits under its roof until all is made. */
  private open(): void {
    const { s } = this;
    if (s.shows.weather && !this.opening && this.list.some((p) => p.making)) [this.opening, s.bare, s.roof] = [MAKING_S, true, 1];
  }
  private opened(dt: number): void {
    if (!this.opening) return;
    this.opening = Math.max(0, this.opening - dt);
    let making = false;
    this.each('making', (p) => (making = !!p.making?.(this.s) || making));
    if (making && this.opening) return;
    this.opening = 0;
    this.s.bare = !anyShown(this.next ?? this.s.shows);
  }
  private change(): void {
    const { s, next } = this;
    if (!next) return;
    this.next = null;
    if (sameShown(next, s.shows)) return;
    s.shows = next;
    const had = new Set(this.list);
    this.list = this.layers.of(next);
    for (const p of had) if (!this.list.includes(p)) this.wants.delete(p);
    // (What has lain still begins as at a jump.)
    this.each('event', (p) => had.has(p) || p.event?.(s, 'jump'));
    this.laid = -1;
    // (Beside what is there already, scenery or life, nothing is taken away to wait.)
    if (s.roof === 1 && !isInside(s.placeTo)) this.open();
  }

  /** One step to `now` ms, without a picture. */
  step(now: number): void {
    this.kept.use();
    const { s } = this;
    const dt = this.last < 0 ? 0 : Math.min(DT, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.laid !== s.laid) {
      this.laid = s.laid;
      this.each('lay', (p) => p.lay?.(s));
    }
    const reach = this.host.reach?.();
    if (reach) (s.reach.clear = s.clear), s.reach.rows(reach, s.geom.H, s.geom.W, s.geom.cell.h);
    s.step(now, dt);
    this.opened(dt);
    this.besides(dt);
    const turning = !!this.next && !s.bare;
    this.veil = this.gone || turning ? Math.max(0, this.veil - dt / (this.gone ? GONE_S : TURN_S)) : Math.min(1, this.veil + dt / GONE_S);
    this.turned();
    this.each('step', (p) => {
      p.step?.(s, dt);
      this.wants.set(p, s.roof === 1 && !p.inside ? 0 : p.wants(s));
    });
  }

  /** One step and, when there is something new to see, its picture. Gives in how many ms it wants to be asked again and whether it drew. */
  frame(now: number): { wait: number; drew: boolean } {
    const real = now;
    this.clock = now = Math.max(this.clock, this.pace.seen(now));
    if (!this.visible || (this.held !== null && this.laid === this.s.laid)) return { wait: IDLE_MS, drew: false };
    now = (this.held ?? now) + this.ahead;
    if (now - this.mainsAt > 5000) [this.mains, this.mainsAt] = [this.host.mains(), now];
    const { s } = this;
    const had = s.quality;
    s.quality = stepped((this.mains ? 1 : BATTERY_Q) * this.slow, had);
    // (Lower because the card is slow, not for the battery: it is warier each time, or it would go down and up for ever.)
    if (s.quality < had && this.slow < 1) this.back = Math.max(LEAST_BACK, this.back / WARIER);
    this.step(now);
    if (!this.veil) {
      if (this.empty) return { wait: this.opening ? MAKING_MS : IDLE_MS, drew: false };
      this.draw(0);
      return { wait: IDLE_MS, drew: true };
    }
    const fps = Math.max(0, ...this.wants.values());
    // (Under a roof with nothing the matter there is nothing to see, whatever the sky outside does.)
    if (s.roof === 1 && fps === 0 && this.empty) return { wait: this.opening ? MAKING_MS : prepared() ? QUIET_MS : 60, drew: false };
    // (A change on its way is seen in every step of it, whoever it is for.)
    const fading = !!this.next || !!this.beside || this.veil !== (this.gone ? 0 : 1) || (s.roof > 0 && s.roof < 1);
    const moving = fading || (s.roof < 1 && s.director.moving(undefined, !!s.director.turn));
    let need = fps <= STILL && moving ? FAST : fps;
    // (Text that comes while the sky stands still: it gives way at once.)
    if (fading) need = FAST;
    if (s.reach.moving) need = Math.max(need, Math.min(SLOW, Math.max(0.5, s.reach.fps)));
    const still = s.still();
    if ((need <= STILL && still === this.still) || (fps === 0 && !moving && this.empty)) {
      this.still = still;
      return { wait: prepared() ? IDLE_MS : 60, drew: false };
    }
    need = Math.min(need, this.focused ? (this.mains ? 60 : BATTERY_FPS) : AWAY_FPS);
    // (It was woken before its time, as by each line of the game's text: what moves goes on when its time comes. It looks round meanwhile.)
    const every = need > STILL ? this.pace.every(real, need) : 0;
    const left = every ? this.lastDrawn + every - now : 0;
    // (Where all goes slowly a change is drawn at once; what goes fast keeps its beat.)
    const early = still === this.still || fading || need >= FAST ? 0.5 * this.beat.screen : Infinity;
    if (this.lastDrawn <= now && left > early) return { wait: Math.min(IDLE_MS, Math.max(1, this.pace.due(this.begun, every) - real)), drew: false };
    this.beat.began((this.begun = real));
    this.still = still;
    this.draw(fps, now, fading || moving);
    this.lastDrawn = now;
    return { wait: every ? Math.min(IDLE_MS, this.pace.due(this.begun, every) - real) : IDLE_MS, drew: true };
  }
  /** What the last picture took, ms, with the card's part (core/sky.ts measures it). (One with only what falls says nothing of the others.) */
  spent(ms: number): void {
    if (!this.entire) return;
    this.beat.ended(this.begun + ms);
    this.took += (ms - this.took) * 0.08;
    if (this.took > BUSY_MS) this.slow = Math.max(LEAST_Q / (this.mains ? 1 : BATTERY_Q), this.slow - 0.02);
    else if (this.took < BUSY_MS * 0.6) this.slow = Math.min(1, this.slow + this.back);
  }

  /** `at`: the clock's ms; `goes`: the state is on its way. */
  draw(fps = 1, at = NaN, goes = true): void {
    this.kept.use();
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
    const { under } = this;
    // What falls is drawn oftener than all that is behind it: that is kept, and laid down again.
    const cut = fps > FAST ? this.list.findIndex((p) => (this.wants.get(p) ?? 0) > FAST) : -1;
    const of = `${cut} ${W} ${H} ${s.quality} ${s.laid}`, still = s.still();
    const often = goes || still !== under.still ? FAST : Math.max(1, ...this.list.slice(0, Math.max(0, cut)).map((p) => this.wants.get(p) ?? 0));
    const kept = cut > 0 && of === under.of && at - under.at < 1000 / often - 0.5 * this.beat.screen;
    this.entire = !kept;
    d.left = kept ? { ...under.left } : {};
    d.values = {
      uSize: [W, H], uTime: s.T % DAY, uBand: s.band, uClear: (s.reach.clear = s.clear), uText: [s.geom.out.x + 82 * s.geom.cell.w, s.geom.out.x + s.geom.out.w],
      uLight: [s.light.x, s.light.y, s.light.k], uLightCol: s.light.color, uAmbient: s.ambient,
      uWind: [s.wind.v, s.wind.gust, s.wind.far], uFlash: [s.flash.x, s.flash.y, s.flash.k], 'uReach[0]': s.reach.now, 'uCalm[0]': s.reach.calm, uDark: s.spell,
    };
    const on = (p: Pass): boolean => fps > 0 && (this.wants.get(p) ?? 0) > 0;
    d.to = back;
    const behind = new Set(this.list.slice(0, Math.max(0, cut)));
    this.each('before', (p) => on(p) && !(kept && behind.has(p)) && p.before?.(d));
    // All of it first in a picture of its own: behind the text no place of it may be bright, whoever drew it.
    const all = d.picture('all', 1);
    let to = cut > 0 ? d.picture('under', 1) : all;
    if (!kept) d.into(to, true);
    const { roof } = s;
    // (On the way in or out: all that comes before what befalls the character.)
    const last = this.list.filter((p) => p.inside).at(-1);
    const over = (p: Pass): void => void (p === last && roof > 0 && roof < 1 && this.less(roof));
    this.each('back', (p) => {
      if (behind.has(p) && kept) return;
      if (to !== all && !behind.has(p)) {
        if (!kept) [under.at, under.still, under.of, under.left] = [at, still, of, { ...d.left }];
        d.into(all);
        d.blend('none');
        d.show(to, 1);
        to = all;
      }
      // (One that failed may have left another picture to draw in.)
      if (d.to !== to) d.into(to);
      over(p);
      if (on(p) && p.back) d.blend('over'), p.back(d);
    });
    d.into(back);
    d.blend('none');
    if (s.reach.fresh) {
      g.activeTexture(g.TEXTURE0);
      g.bindTexture(g.TEXTURE_2D, this.lying);
      fill(ACROSS, LINES, s.reach.under, 'r');
      s.reach.fresh = false;
    }
    this.calm.use(d, { uDrain: [s.drain, s.beat], uLines: s.reach.lines }, [all.tex, this.lying]);
    full(back);
    this.fade(back, protect);
    d.into(front, true);
    this.frontEmpty = true;
    this.each('front', (p) => {
      if (d.to !== front) d.into(front);
      if (!this.frontEmpty) over(p);
      if (!on(p) || !p.front) return;
      d.blend('over');
      if (p.front(d) !== false) this.frontEmpty = false;
    });
    if (d.to !== front) d.into(front);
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
