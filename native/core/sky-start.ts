// The start page's sky, moving (src/start/sky/index.ts `mountStartSky`, as
// its high tier): the web's own parts, drawn in the weather's thread into one
// picture that lies behind the menu and all its pages.

import { startGameMinutes } from '../../src/start/clock';
import { Bodies, glowSprite } from '../../src/start/sky/bodies';
import { CLOUD_BAND, Clouds } from '../../src/start/sky/clouds';
import { type SkyScene, skyLayers, skySceneAt } from '../../src/start/sky/look';
import { paintLayers } from '../../src/start/sky/paint-layers';
import { pageSkyParams } from '../../src/start/sky/params';
import { Precip } from '../../src/start/sky/precip';
import { GlCanvas } from './gl-canvas';

export interface StartPage {
  t: 'start';
  /** The window, logical px. */
  w: number;
  h: number;
  dpr: number;
  /** The game's clock (src/start/clock.ts), and a check's own sky (`?skyHour=…`). */
  epoch: number;
  search: string;
}

/** Px a logical px, as the web's high tier has them; the smooth layers need few. */
const [RATIO, CLOUD, SMOOTH] = [1.5, 0.5, 0.25];
/** Least ms between two pictures: rain and snow, stars and clouds, a sun that only creeps, a window without the keys. */
const [FALL, DRIFT, CREEP, AWAY] = [30, 32, 95, 80];
/** The smooth layers are drawn again so often: the sky changes over game minutes. */
const SMOOTH_MS = 500;

type Ctx = CanvasRenderingContext2D;
const ctx = (c: GlCanvas): Ctx => c.getContext() as unknown as Ctx;
const as = (c: GlCanvas): CanvasImageSource => c as unknown as CanvasImageSource;

export class StartSky {
  readonly out = new GlCanvas();
  private readonly back = new GlCanvas();
  private readonly air = new GlCanvas();
  private readonly cloud = new GlCanvas();
  private readonly fall = new GlCanvas();
  private readonly bodies = new Bodies(1);
  private readonly clouds = new Clouds(55);
  private readonly precip = new Precip(glowSprite(64), 7);
  private scene: SkyScene;
  private dpr = 1;
  private at = 0;
  private smoothAt = -Infinity;
  private wait = 0;
  private readonly mouse = { x: 0.5, y: 0.5, sx: 0.5, sy: 0.5 };

  constructor(private p: StartPage, private readonly now: () => number) {
    this.scene = this.look();
    this.size(p);
  }

  size(p: StartPage): void {
    this.p = p;
    this.dpr = Math.min(p.dpr, RATIO);
    const set = (c: GlCanvas, w: number, h: number): void => {
      c.width = Math.max(1, Math.ceil(w));
      c.height = Math.max(1, Math.ceil(h));
    };
    for (const c of [this.out, this.fall]) set(c, p.w * this.dpr, p.h * this.dpr);
    for (const c of [this.back, this.air]) set(c, p.w * SMOOTH, p.h * SMOOTH);
    set(this.cloud, p.w * CLOUD, p.h * CLOUD_BAND * CLOUD);
    this.precip.layout(p.w, p.h);
    this.smoothAt = -Infinity;
    this.wait = 0;
  }
  /** The pointer, 0..1 of the window: the near lies a little to the side of the far. */
  pointer(x: number, y: number): void {
    [this.mouse.x, this.mouse.y] = [x, y];
  }

  private look(): SkyScene {
    return skySceneAt(startGameMinutes(Date.now(), this.p.epoch), { view: { w: this.p.w, h: this.p.h }, weather: pageSkyParams().weather ?? null });
  }

  /** Draws what is due; false: nothing was. */
  step(focused: boolean): boolean {
    const now = this.now();
    if (now - this.at < Math.max(this.wait, focused ? 0 : AWAY) - 4) return false;
    // (`skyFreeze`, for a check: the same picture whenever it is drawn.)
    const still = pageSkyParams().freeze;
    const dt = still ? 0 : Math.min(0.05, Math.max(0, (now - this.at) / 1000));
    this.at = now;
    const t = still ? 0 : now / 1000;
    const { dpr, mouse, precip, clouds, bodies } = this;
    const { w, h } = this.p;
    const s = (this.scene = this.look());
    if (now - this.smoothAt >= SMOOTH_MS || (pageSkyParams().speed ?? 1) > 20) {
      const all = this.smoothAt < 0;
      this.smoothAt = now;
      const layers = skyLayers(s);
      for (const [c, list] of [[this.back, layers.back], [this.air, layers.air]] as const) {
        const x = ctx(c);
        x.setTransform(1, 0, 0, 1, 0, 0);
        x.clearRect(0, 0, c.width, c.height);
        x.setTransform(SMOOTH, 0, 0, SMOOTH, 0, 0);
        paintLayers(x, list, 0, 0, w, h);
      }
      bodies.refresh(s);
      clouds.refresh(s, s.g, CLOUD);
      if (all) clouds.work(Infinity);
    }
    const ease = 1 - Math.exp(-dt * 3);
    mouse.sx += (mouse.x - mouse.sx) * ease;
    mouse.sy += (mouse.y - mouse.sy) * ease;
    const par = { x: (mouse.sx - 0.5) * 2 + Math.sin(t * 0.05) * 0.25, y: (mouse.sy - 0.5) * 2 };
    bodies.update(s, dt, true);
    clouds.work(2);

    const x = ctx(this.out);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'copy';
    x.drawImage(as(this.back), 0, 0, this.out.width, this.out.height);
    x.globalCompositeOperation = 'source-over';
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    bodies.draw(x, s, t, par, 1);
    const cloudy = clouds.visible(s);
    if (cloudy) {
      clouds.draw(ctx(this.cloud), s, CLOUD, s.g, precip.flash);
      x.globalAlpha = Clouds.opacity(s);
      x.drawImage(as(this.cloud), 0, 0, w, h * CLOUD_BAND);
      x.globalAlpha = 1;
    }
    x.drawImage(as(this.air), 0, 0, w, h);
    const falls = precip.active(s) || precip.dirty || s.weather.storm > 0.5;
    if (falls) {
      const f = ctx(this.fall);
      f.setTransform(dpr, 0, 0, dpr, 0, 0);
      precip.draw(f, s, t, dt, par, false, 1);
      if (precip.dirty) x.drawImage(as(this.fall), 0, 0, w, h);
    }
    const moves = cloudy || bodies.busy(s) || Math.abs(mouse.x - mouse.sx) + Math.abs(mouse.y - mouse.sy) > 0.01;
    this.wait = falls ? FALL : moves ? DRIFT : CREEP;
    return true;
  }
  /** ms until the next picture. */
  get due(): number {
    return this.wait - (this.now() - this.at);
  }
}
