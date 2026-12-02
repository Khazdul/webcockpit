// The browser a scene is recorded in: Playwright's Chromium in one of the
// capture modes measured for ADR 0133, a page at 1600×900 CSS px with
// MUME's date pinned and the user's keys and pointer logged for overlays.
import { type Browser, type BrowserContext, type Page, chromium } from '@playwright/test';
import { pinGameMoment } from '../../../scripts/lib/mume-feed.ts';

export const VIEWPORT = { width: 1600, height: 900 };

export interface CaptureMode {
  /** Headed: a real window (XWayland or Wayland), drawn on the GPU. */
  headed: boolean;
  /** Device pixel ratio: the recording is VIEWPORT × dpr. */
  dpr: number;
  /** Playwright's channel: undefined = the headless shell (headless) or Chromium (headed); 'chromium' = Chromium's new headless mode. */
  channel?: 'chromium';
  /** Extra Chromium switches. */
  args?: string[];
  /** The screencast's image format. */
  format: 'jpeg' | 'png';
  /** JPEG quality, 0–100. */
  quality?: number;
}

/**
 * The discrete GPU (NVIDIA) for a headless Chromium: ANGLE on Vulkan without
 * a window surface. Plain `--use-angle=vulkan` leaves the page without
 * WebGL2 (the map then shows "WebGL2 is not available"); `gpu-probe.ts`
 * lists what each flag set gives.
 */
const NVIDIA = ['--ignore-gpu-blocklist', '--use-angle=vulkan', '--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan', '--disable-vulkan-surface', '--enable-gpu-rasterization'];
/** The integrated GPU (Intel, Mesa) for a headless Chromium: ANGLE on OpenGL ES (what a headed window uses here too). */
const INTEL = ['--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=gl', '--enable-gpu-rasterization'];

/** The capture modes (measured in ADR 0133); DEFAULT_MODE is the one it chose. */
export const MODES: Record<string, CaptureMode> = {
  // Playwright's headless shell as it comes: SwiftShader (CPU) for WebGL and raster.
  'headless-2': { headed: false, dpr: 2, format: 'jpeg', quality: 95 },
  'headless-1.5': { headed: false, dpr: 1.5, format: 'jpeg', quality: 95 },
  // Chromium's new headless mode on a GPU.
  'nvidia-2': { headed: false, dpr: 2, channel: 'chromium', args: NVIDIA, format: 'jpeg', quality: 95 },
  'nvidia-2-png': { headed: false, dpr: 2, channel: 'chromium', args: NVIDIA, format: 'png' },
  'nvidia-2-q100': { headed: false, dpr: 2, channel: 'chromium', args: NVIDIA, format: 'jpeg', quality: 100 },
  'intel-2': { headed: false, dpr: 2, channel: 'chromium', args: INTEL, format: 'jpeg', quality: 95 },
  'intel-1.5': { headed: false, dpr: 1.5, channel: 'chromium', args: INTEL, format: 'jpeg', quality: 95 },
  'intel-1.5-q100': { headed: false, dpr: 1.5, channel: 'chromium', args: INTEL, format: 'jpeg', quality: 100 },
  'intel-1.5-png': { headed: false, dpr: 1.5, channel: 'chromium', args: INTEL, format: 'png' },
  // 1600×900 CSS at 1.2 is 1920×1080: the film's own size, no scaling after.
  'intel-1.2-png': { headed: false, dpr: 1.2, channel: 'chromium', args: INTEL, format: 'png' },
  // The balloon film (lib/balloon-state.ts): 1918 px over 1600 CSS, frame-stepped.
  'intel-1918-png': { headed: false, dpr: 1918 / 1600, channel: 'chromium', args: INTEL, format: 'png' },
  // A tablet (820×1180 CSS) at its own size: no more pixels than the film can show of it.
  'intel-1-png': { headed: false, dpr: 1, channel: 'chromium', args: INTEL, format: 'png' },
  // a quick preview (960 × 540): a stepped take at a quarter of the pixels
  'intel-0.6-png': { headed: false, dpr: 0.6, channel: 'chromium', args: INTEL, format: 'png' },
  'nvidia-1.2-png': { headed: false, dpr: 1.2, channel: 'chromium', args: NVIDIA, format: 'png' },
  'intel-1.2-q100': { headed: false, dpr: 1.2, channel: 'chromium', args: INTEL, format: 'jpeg', quality: 100 },
  'intel-2-png': { headed: false, dpr: 2, channel: 'chromium', args: INTEL, format: 'png' },
  'intel-2-q90': { headed: false, dpr: 2, channel: 'chromium', args: INTEL, format: 'jpeg', quality: 90 },
  'intel-2-novsync': { headed: false, dpr: 2, channel: 'chromium', args: [...INTEL, '--disable-gpu-vsync'], format: 'jpeg', quality: 95 },
  'intel-shell-2': { headed: false, dpr: 2, args: [...INTEL.slice(0, 2), '--use-angle=gl-egl', '--enable-gpu-rasterization'], format: 'jpeg', quality: 95 },
  // A real window (XWayland/Wayland, the Intel GPU). Under a tiling compositor (Hyprland) its size is not ours to set.
  'headed-2': { headed: true, dpr: 2, format: 'jpeg', quality: 95 },
  'headed-2-png': { headed: true, dpr: 2, format: 'png' },
};
/**
 * The film's default (ADR 0133 addendum): 1600×900 CSS at DPR 1.2 is the
 * film's own 1920×1080, and PNG frames carry dark gradients without the
 * JPEG's blocks and chroma steps, at about 46 fps (JPEG q100 holds 60 but
 * bands the glows). A busy scene may ask for `intel-1.2-q100` (Scene.mode).
 */
export const DEFAULT_MODE = 'intel-1.2-png';

export async function launch(mode: CaptureMode): Promise<Browser> {
  return chromium.launch({
    headless: !mode.headed,
    ...(mode.channel ? { channel: mode.channel } : {}),
    args: [
      ...(mode.args ?? []),
      // The screencast captures at the screen's scale, not the context's emulated one: the screen gets the same.
      `--force-device-scale-factor=${mode.dpr}`,
      // A recording must not be throttled when its window is covered or unfocused.
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      ...(mode.headed ? [`--window-size=${VIEWPORT.width},${VIEWPORT.height + 120}`] : []),
    ],
  });
}

/**
 * Keys and pointer events in the page, epoch ms from the page's
 * `performance` clock (not `Date`, which a scene may shift): the same wall
 * clock as the screencast's frame timestamps, so the recorder turns them
 * into the timeline's `input` (s from the first frame, video px).
 */
export interface InputEvent {
  at: number;
  type: string;
  key?: string;
  x?: number;
  y?: number;
}

export interface PageOptions {
  /** MUME's game moment (s since year 0) the page's clock is pinned to (default GAME_MOMENT_S). */
  moment?: number;
  /**
   * The page's date (epoch ms at load): `Date` in the page runs on from it
   * (a constant shift; rAF, timers and `performance` are untouched, unlike
   * Playwright's page.clock). Workers keep the real date, so a scene that
   * pins the weather by the clock should not shift far.
   */
  now?: number;
  /**
   * Seeds the page's `Math.random` (mulberry32): the start page's quote, the
   * stars and anything else random come out the same on every take.
   */
  seed?: number;
  /** The page's size in CSS px (default VIEWPORT). */
  viewport?: { width: number; height: number };
  /** A phone or tablet: mobile and touch emulation (ADR 0140: a touch device's layout follows its size). */
  mobile?: boolean;
}

export async function newPage(browser: Browser, mode: CaptureMode, baseURL: string, o: PageOptions = {}): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({
    viewport: o.viewport ?? VIEWPORT,
    deviceScaleFactor: mode.dpr,
    baseURL,
    ...(o.mobile ? { isMobile: true, hasTouch: true } : {}),
  });
  if (o.now !== undefined) {
    await ctx.addInitScript((shift) => {
      const Real = Date;
      const now = (): number => Real.now() + shift;
      // `new Date()` and `Date.now()` shifted; `new Date(x)`, parse, UTC as they are.
      const Shifted = function (this: unknown, ...a: unknown[]) {
        if (!new.target) return new Real(now()).toString();
        return a.length === 0 ? new Real(now()) : new (Real as unknown as new (...b: unknown[]) => Date)(...a);
      } as unknown as DateConstructor;
      Object.setPrototypeOf(Shifted, Real);
      Object.defineProperty(Shifted, 'prototype', { value: Real.prototype });
      Shifted.now = now;
      globalThis.Date = Shifted;
    }, o.now - Date.now());
  }
  if (o.seed !== undefined) {
    await ctx.addInitScript((seed) => {
      let a = seed >>> 0;
      Math.random = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }, o.seed);
  }
  await pinGameMoment(ctx, o.moment);
  await ctx.addInitScript(() => {
    type Ev = { at: number; type: string; key?: string; x?: number; y?: number };
    const opt = { capture: true, passive: true };
    const t = (): number => performance.timeOrigin + performance.now();
    const listen = (push: (e: Ev) => void): void => {
      addEventListener('keydown', (e) => push({ at: t(), type: 'key', key: e.key }), opt);
      addEventListener('pointerdown', (e) => push({ at: t(), type: 'down', x: e.clientX, y: e.clientY }), opt);
      addEventListener('pointerup', (e) => push({ at: t(), type: 'up', x: e.clientX, y: e.clientY }), opt);
      // Every move: a later scene's cursor overlay follows the pointer through the Settings popup.
      addEventListener('pointermove', (e) => push({ at: t(), type: 'move', x: e.clientX, y: e.clientY }), opt);
      addEventListener('wheel', (e) => push({ at: t(), type: 'wheel', x: e.clientX, y: e.clientY }), opt);
    };
    // A frame in the page (the watch page's sandboxed replay) hands its events to the page, which
    // places them by the frame's box: the pointer is followed over it too.
    if (window.top !== window) {
      listen((e) => parent.postMessage({ __recIn: e }, '*'));
      return;
    }
    // The log lives across the tab's page loads (a take that reloads: film 2's account and watch
    // pages): it is kept in sessionStorage as a page goes and read back by the next one.
    const KEPT = '__recInput';
    let log: Ev[] = [];
    try {
      log = JSON.parse(sessionStorage.getItem(KEPT) ?? '[]') as Ev[];
      sessionStorage.removeItem(KEPT);
    } catch {
      log = [];
    }
    (window as unknown as { __recInput: Ev[] }).__recInput = log;
    addEventListener('pagehide', () => {
      try {
        sessionStorage.setItem(KEPT, JSON.stringify(log));
      } catch {
        /* too large or no storage: this page's events are lost */
      }
    });
    listen((e) => log.push(e));
    addEventListener('message', (m) => {
      const e = (m.data as { __recIn?: Ev } | null)?.__recIn;
      if (!e) return;
      const f = [...document.querySelectorAll('iframe')].find((x) => x.contentWindow === m.source);
      const r = f?.getBoundingClientRect();
      // timed by the page's clock as it arrives (a stepped take's frame keeps its own: film 3's watch page)
      const at = t();
      log.push(e.x !== undefined && r ? { ...e, at, x: e.x + r.left + (f!.clientLeft ?? 0), y: (e.y ?? 0) + r.top + (f!.clientTop ?? 0) } : { ...e, at });
    });
    // The page's own long frames (over 40 ms between animation frames), to tell a hitch in the
    // client from one in the capture (record/intervals.ts)
    let last = 0;
    const raf = (now: number): void => {
      if (last && now - last > 40) log.push({ at: performance.timeOrigin + now, type: 'longframe', key: String(Math.round(now - last)) });
      last = now;
      requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.warn(`  page error: ${e.message}`));
  return { ctx, page };
}

/** The input events logged since the page loaded. */
export async function inputEvents(page: Page): Promise<InputEvent[]> {
  return page.evaluate(() => (window as unknown as { __recInput?: InputEvent[] }).__recInput ?? []);
}
