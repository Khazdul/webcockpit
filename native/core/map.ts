// The map's own V8 thread (app/src/map.rs): the web client's map worker
// with its WebGL2 renderer, unchanged, drawing into textures that the
// window shows. Messages are the worker's protocol (src/map/protocol.ts),
// and a few of ours for the learned ids, which the core's thread stores.

import type { LevelName, Quality } from './map3d/levels';
import type { LearnedIdStore } from '../../src/map/worker/ids';
import type { MainToWorker, WorkerToMain } from '../../src/map/protocol';
import { LOOK_IMAGE_URL_PREFIX } from '../../shared/cloud/api';
import { type MapToolResponse, runMapToolRequest } from '../../src/map/tools';
import { MapWorkerCore } from '../../src/map/worker/core';
import type { Hovered } from './ui/room-box';
import { roomAt } from '../../src/map/hover';
import { outsideFlat } from './map-company';
import { type FromGuide, MapGuide, type ToGuide } from './map-guide';
import { Throw } from './map-throw';
import { litRooms } from './map-layers';
import { LAB, type MapStyle } from './lab';
import type { Ties } from './map3d/ties';
import { Fog, type FromFog, type ToFog } from './fog/fog';
import { appDrawing } from './map3d/drawing';
import { STYLES } from './map3d/index';
import { NOON, type SkyNow } from './map3d/light';
import { Program } from './map3d/gl';
import { StyledRenderer } from './map3d/styled';
import { exitHints } from './exits-line';
import type { PlaceKind } from './place';

/** Another player's shared image (`shared`), which the core fetches, and a drawing as SVG to make a token's picture of. */
type TokenArt = { t: 'shared'; id: string; bytes: Uint8Array | null } | { t: 'drawing'; key: string; svg: string };
/** A file to look at before it becomes the map. */
type Check = { t: 'check'; n: number; bytes: ArrayBuffer };
/** The layers to light over the map, by id (map-layers.ts). */
type Layers = { t: 'layers'; ids: string[] };
/** On the landscape: lines between the rooms; land without rooms greyed. */
type Grid = { t: 'grid'; on: boolean; grey: boolean };
/** Which connections each kind of map shows; the mouse has left the map. */
type Fine = { t: 'quality'; quality: Quality; auto: LevelName };
type Tied = { t: 'ties'; modes: Record<MapStyle, Ties> } | { t: 'away' };
/** The map in 3D (map3d/): which look, the light there is, the hand that turns it (CSS px), north up again. */
type Styled = { t: 'style'; name: MapStyle } | { t: 'light'; sky: SkyNow } | { t: 'turn'; dx: number; dy: number } | { t: 'north' }
  /** The hand is on the map: it lies still; and let go of it, with this speed (map-throw.ts). */
  | { t: 'hold' } | { t: 'throw'; turns: boolean; vx: number; vy: number; ago: number }
  /** Where the character has come to, settled (core/weather.ts). */
  | { t: 'under'; kind: PlaceKind; lamp: number };
export type ToMap = MainToWorker | ToGuide | ToFog | TokenArt | Check | Layers | Grid | Fine | Tied | Styled | { t: 'ids'; n: number; rows: [number, number][] };
export type FromMap = WorkerToMain /** `why` is empty: an earlier start never finished it. */ | { t: 'fell'; why: string }
  /** What `auto` has come to; and that pictures of a level the player chose take so long, ms (0: no more). */
  | { t: 'auto'; level: LevelName } | { t: 'slow'; ms: number } | FromGuide | FromFog | { t: 'turned'; on: boolean } | { t: 'checked'; n: number; answer: MapToolResponse } | { t: 'shared'; id: string } | { t: 'idsLoad'; n: number; hash: string } | { t: 'idsSave'; hash: string; ids: readonly (readonly [number, number])[] };

declare const mapGl: WebGL2RenderingContext & { screen: number };
const post = (m: FromMap): void => host.post(host.pack(m));

let last = 0;
const flung = new Throw();
/** The map goes on after the hand has let go. */
const goOn = (): void => {
  const seen = styled?.seenAt(last) ?? last;
  const by = flung.step(seen, core.view, seen - last);
  if (!by) return;
  if (flung.turns) styled?.turn(...by);
  else core.handle({ t: 'pan', dx: by[0], dy: by[1] });
  flung.left(core.view);
};

const asked = new Map<number, (rows: [number, number][]) => void>();
let seq = 0;
const ids: LearnedIdStore = {
  load: (hash) =>
    new Promise((done) => {
      asked.set(++seq, done);
      post({ t: 'idsLoad', n: seq, hash });
    }),
  save: async (hash, list) => post({ t: 'idsSave', hash, ids: list }),
};

const pictures = new Map<string, (b: Uint8Array | null) => void>();
/** The map asks for a shared image by its address: this thread has no net, the core has. */
const shared = async (id: string): Promise<Response> => {
  const b = await new Promise<Uint8Array | null>((done) => {
    pictures.set(id, done);
    post({ t: 'shared', id });
  });
  return { ok: b !== null, status: b ? 200 : 404, blob: async () => new Blob([b as BlobPart]) } as Response;
};

/** What waits comes in between: a map file is unpacked, read and built one after the other, 0.3 s in all (`digest` in gl-shim.js lies between the last two). */
const breathe = (): Promise<void> => new Promise((done) => setTimeout(done, 0));
const inflate = async (z: Uint8Array, max?: number): Promise<Uint8Array<ArrayBuffer>> => {
  const out = new Uint8Array(host.inflate(z, max ?? 0));
  await breathe();
  return out;
};

let styled: StyledRenderer | null = null;
let look: MapStyle = 'flat';
let left = host.madeNot();
// (The programs for Direct3D's compiler: map3d/loops.ts.)
Program.loose = host.system() === 'Windows';
let sky: SkyNow = NOON;
let grid = true;
let quality: [Quality, LevelName] = [LAB.map.quality, LAB.map.auto];
let grey = true;
let ties: Record<MapStyle, Ties> = LAB.map.connections;
/** Under what roof the character is. */
let under: PlaceKind = 'unknown';
let lamp = 1;
const fog: Fog = new Fog({ post, now: () => host.now(), redraw: () => core.requestRender(), hash: () => core.tracker.mapHash });

const core = new MapWorkerCore({
  post: (m) => {
    if (m.t === 'frame') return guide.looked();
    // (A room nobody has seen does not say its name.)
    if (m.t === 'roomAt' && m.info && m.room !== null) {
      // (On a sign of the Landscape the box says what it stands for.)
      const sign = styled?.projection ? styled.sign : null;
      post(fog.hides(m.room) ? { ...m, info: { name: 'Not seen yet', note: '' } } : sign ? { ...m, info: { ...m.info, sign } as Hovered } : m);
    } else post(m);
    if (m.t === 'roomAt') styled?.point(m.room !== null && !fog.hides(m.room) ? m.room : -1);
    guide.said(m);
  },
  createCanvas: (width, height) => ({ width, height, getContext: () => mapGl, transferToImageBitmap: () => (host.glPresent(), styled?.took(host.now() - last)) }) as unknown as OffscreenCanvas,
  requestFrame: (cb) => {
    const now = host.now();
    setTimeout(() => {
      styled?.began((last = host.now()));
      const c = (core as unknown as { canvas: OffscreenCanvas | null }).canvas;
      if (c) mapGl.screen = host.glBegin(c.width, c.height);
      goOn();
      cb();
      if (flung.on) core.requestRender();
    }, (styled?.next(now) ?? now) - now);
  },
  fetch: (input) => (typeof input === 'string' && input.startsWith(LOOK_IMAGE_URL_PREFIX) ? shared(input.slice(LOOK_IMAGE_URL_PREFIX.length)) : fetch(input)),
  inflate,
  now: () => host.now(),
  // (Every room gone through is asked for here, one by one.)
  roomExits: (map, room) => (fog.here(room), exitHints(map, room)),
  ids,
  createRenderer: (gl, assets, onChange, tiles) => {
    styled = new StyledRenderer({
      gl, assets, onChange, fog, style: tiles, styles: STYLES, drawing: appDrawing,
      turned: (on) => post({ t: 'turned', on }),
      now: () => host.now(),
      led: () => guide.company.room,
      mains: () => host.onMains(),
      shown: () => host.mapShown(),
      screen: () => host.mapScreen(),
      failed: (why) => post({ t: 'fell', why }),
      auto: (level) => post({ t: 'auto', level }),
      slow: (ms) => post({ t: 'slow', ms }),
      making: (name) => host.making(name),
      shelf: () => {
        const map = core.tracker.mapHash.slice(0, 16);
        return map === '' ? null : { get: (name) => host.kept(`${map}-${name}`), put: (name, v) => host.keep(`${map}-${name}`, v), drop: () => host.unkeep(map) };
      },
      made: (name, parts, longest) => {
        const all = parts.at(-1)!;
        const each = parts.slice(0, -1).map((p, i) => `${p.name} ${Math.round(parts[i + 1]!.work - p.work)}/${Math.round(parts[i + 1]!.at - p.at)}`);
        console.log(`map: ${name} was made in ${Math.round(all.at)} ms, ${Math.round(all.work)} of them work, the longest piece ${Math.round(longest)}, by ${Math.round(host.now())} (work/time: ${each.join(', ')})`);
      },
    });
    styled.setQuality(...quality);
    styled.setSky(sky);
    styled.setGrid(grid);
    styled.setGrey(grey);
    styled.setTies(ties);
    styled.setUnder(under, lamp);
    styled.choose(look);
    return styled;
  },
});
/** The search, the way to a room and the player's own notes (map-guide.ts). */
const guide = new MapGuide(core, post, () => host.now());
guide.under = (x, y, w, h) => {
  const { map, view } = core;
  const slanted = styled?.projection;
  return map && ((slanted ? slanted.roomAt(map, view, x, y) : roomAt(map, view, w, h, x, y))?.room ?? null);
};
guide.hides = (room) => fog.hides(room);
guide.lens = () => styled?.lens ?? null;
guide.over = (view) => (guide.company.leapt(), styled?.leap(view));
guide.company.scene = () => styled?.drawn ?? null;
guide.company.outside = () => styled?.lens?.outside ?? outsideFlat(core.view, ...guide.sides);


const bitmap = (svg: string): ImageBitmap => {
  const [width, height, data] = host.drawing(svg, 128, 128);
  return { width, height, data: new Uint8Array(data), close() {} } as unknown as ImageBitmap;
};
// How many more stand in a room (the worker writes it on a 2D canvas; Hack is 0.602 em wide).
const more = new Map<number, ImageBitmap>();
core.tokenImages.plus = (n) => {
  const text = `+${n}`;
  if (!more.has(n)) more.set(n, bitmap(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><text x="64" y="94" text-anchor="middle" font-family="Hack" font-weight="700" font-size="${Math.min(74, 115 / (0.602 * text.length))}" fill="#fbe7c2">${text}</text></svg>`));
  return more.get(n)!;
};

Object.assign(globalThis, {
  mapMessage(b: ArrayBuffer): void {
    const m = host.unpack(b) as ToMap;
    if (m.t === 'shared') {
      pictures.get(m.id)?.(m.bytes);
      return void pictures.delete(m.id);
    }
    if (m.t === 'drawing') return core.handle({ t: 'tokenImage', key: m.key, bitmap: bitmap(m.svg) });
    if (m.t === 'layers') return core.setLayers(m.ids.length ? (map) => litRooms(map, m.ids) : null);
    if (m.t === 'ties') return (ties = m.modes), styled?.setTies(ties);
    if (m.t === 'away') return styled?.point(-1);
    if (m.t === 'quality') return (quality = [m.quality, m.auto]), styled?.setQuality(...quality);
    if (m.t === 'grid') return (grid = m.on), (grey = m.grey), styled?.setGrid(grid), styled?.setGrey(grey);
    if (m.t === 'check') {
      const { n } = m;
      return void runMapToolRequest({ t: 'validate', bytes: m.bytes }, { fetch, inflate }).then((answer) => post({ t: 'checked', n, answer }));
    }
    if (m.t === 'seek' || m.t === 'spot' || m.t === 'wide' || m.t === 'unmark' || m.t === 'marks' || m.t === 'home' || m.t === 'way' || m.t === 'own' || m.t === 'about' || m.t === 'company') return guide.handle(m);
    if (m.t === 'style') {
      // An earlier start ended while a look was being made: perhaps by that. The flat map, until the player asks again.
      const was = left;
      left = '';
      if (was && m.name !== 'flat') return host.making(''), post({ t: 'fell', why: '' });
      return (look = m.name), styled?.choose(look);
    }
    if (m.t === 'light') return styled ? styled.setSky((sky = m.sky)) : void (sky = m.sky);
    if (m.t === 'under') {
      [under, lamp] = [m.kind, m.lamp];
      return styled?.setUnder(under, lamp);
    }
    if (m.t === 'hold') return guide.company.held(), flung.stop();
    if (m.t === 'throw') return flung.go(m.turns, m.vx, m.vy, host.now() - m.ago, core.view) ? core.requestRender() : undefined;
    if (m.t === 'turn') return styled?.turn(m.dx, m.dy);
    if (m.t === 'north') return flung.stop(), styled?.north();
    if (m.t === 'fog' || m.t === 'fogWho' || m.t === 'fogRun' || m.t === 'fogKnown') return fog.take(m);
    if (m.t !== 'ids') {
      guide.told(m);
      core.handle(m);
      return m.t === 'events' ? guide.company.heard(m.events.some((e) => e.k === 'conn' && e.state === 'disconnected' && !e.replay)) : undefined;
    }
    asked.get(m.n)?.(m.rows);
    asked.delete(m.n);
  },
});
