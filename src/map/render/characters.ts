// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 The WebCockpit Authors
// Derived from MMapper 26.06.0 (https://github.com/MUME/MMapper),
// Copyright (C) 2019-2026 The MMapper Authors. Modified for WebCockpit
// (2026-09-28): rewritten in TypeScript and WebGL2; see
// THIRD_PARTY_NOTICES.md "MMapper-derived code".
//
// The player, group mates and the prespam path (research §6–§7), rebuilt
// per frame from the Scene (a handful of vertices). Ported from MMapper
// 26.06.0 display/Characters.cpp and display/MapCanvasData.cpp (MapScreen
// visibility and proxy location; GPL-2.0-or-later). Pure.
//
// Script marks (ADR 0057; WebCockpit's own) are drawn first: a fill and an
// outline a little larger than the room, a screen dot when rooms are
// small, an edge arrow when off view, the layer arrow on another layer.
//
// Tokens (stage 80 §7, ADR 0171): with `scene.tokens`, at TOKEN_MIN_PX CSS
// px a room and more on the view's layer and outside the far style, the
// boxes give way to round tokens (token-layout.ts), one quad each in
// `tokens`. The off-screen and layer arrows, the path and the name labels
// are made exactly as for the boxes; an unlocated player keeps the far
// marker. Otherwise nothing changes: the same geometry as before.

import type { MapData } from '../model';
import type { Scene } from '../scene';
import { type View, pxPerRoom } from '../view';
import { type FontMetrics, FontVerts, layoutText } from './font';
import { ColorTris, lineQuad, lineQuadSafe, perpendicularNormal, type Vec3, vec } from './geometry';
import { type RGBA, rgb, textColor, withAlpha } from './palette';
import { L256 } from './textures';
import { ringRgb } from '../../looks/ring';
import { vitalTone } from '../../gmcp/vital-tone';
import type { SceneTokens } from '../scene';
import type { TokenFace } from '../protocol';
import { type RoomToken, TOKEN_MIN_PX, type TokenQuad, layoutRoom } from './token-layout';

const PATH_LINE_WIDTH = 0.1;
/** Round point diameter at the end of the path, physical px. */
const PATH_POINT_SIZE = 8;
/** GL line width of the far-style outlines, physical px. */
const CHAR_LINE_WIDTH = 2;
const FILL_ALPHA = 0.1;
const LINE_ALPHA = 0.9;
/** MapScreen::DEFAULT_MARGIN_PIXELS. */
const MARGIN = 24;
/** Zoom at or below which characters use the far (outline) style. */
export const CHAR_FAR_ZOOM = 0.4;
/** Most off-view arrows per mark (nearest rooms first). */
export const MARK_ARROWS = 8;
/** Below this many CSS px per room a mark also gets a screen dot. */
export const MARK_DOT_BELOW = 12;
/** The dot's size, CSS px. */
const MARK_DOT = 16;
/** How far a mark's box reaches past its room, in rooms. */
const MARK_PAD = 0.12;
/** 45/π degrees: rotation step of extra characters in one room. */
const MAGIC_ANGLE = 45 / Math.PI;

/** Viewport projection in CSS px (y down), MMapper's 2D camera. */
export class Screen {
  constructor(
    readonly view: View,
    readonly w: number,
    readonly h: number,
    /** An arrow at the edge keeps so far out of the corners, CSS px (the desktop app). */
    readonly corner = 0,
  ) {}

  project(p: Vec3): [number, number] | null {
    if (60 - 7 * p[2] <= 5) return null; // behind MMapper's near plane
    const s = pxPerRoom(this.view.zoom, p[2]);
    return [this.w / 2 + (p[0] - this.view.x) * s, this.h / 2 - (p[1] - this.view.y) * s];
  }

  /** 0 inside the margin, 1 on it, 2 outside, 3 off screen (MapScreen::testVisibility). */
  visibility(p: Vec3, margin: number): 0 | 1 | 2 | 3 {
    const q = this.project(p);
    if (!q) return 3;
    const d = Math.min(this.w / 2 - Math.abs(q[0] - this.w / 2), this.h / 2 - Math.abs(q[1] - this.h / 2));
    const lo = Math.floor(margin);
    if (d < lo) return 2;
    if (d > lo + 1) return 0;
    return 1;
  }

  roomVisible(x: number, y: number, z: number, margin: number): boolean {
    for (let i = 0; i < 4; i++) {
      if (this.visibility([x + (i & 1), y + ((i >> 1) & 1), z], margin) >= 2) return false;
    }
    return true;
  }

  centre(): Vec3 {
    return [this.view.x, this.view.y, this.view.layer];
  }

  /** The point on the line centre → p that sits on the margin (MapScreen::getProxyLocation), out of the corners. */
  proxy(p: Vec3, margin: number): Vec3 {
    const q = this.onEdge(p, margin);
    const at = this.corner > 0 ? this.project(q) : null;
    if (!at) return q;
    const [x, y] = at;
    const [inX, inY] = [Math.min(x, this.w - x), Math.min(y, this.h - y)];
    if (inX >= this.corner || inY >= this.corner || this.w < 3 * this.corner || this.h < 3 * this.corner) return q;
    // Along the edge it lies on.
    const s = pxPerRoom(this.view.zoom, q[2]);
    if (inY <= inX) return [q[0] + ((x < this.w / 2 ? 1 : -1) * (this.corner - inX)) / s, q[1], q[2]];
    return [q[0], q[1] - ((y < this.h / 2 ? 1 : -1) * (this.corner - inY)) / s, q[2]];
  }
  private onEdge(p: Vec3, margin: number): Vec3 {
    const c = this.centre();
    const v = this.visibility(p, margin);
    if (v <= 1) return p;
    let f = 0.5;
    let step = 0.25;
    let best = c;
    let bestF = 0;
    for (let i = 0; i < 23; i++, step *= 0.5) {
      const t: Vec3 = [c[0] + (p[0] - c[0]) * f, c[1] + (p[1] - c[1]) * f, c[2] + (p[2] - c[2]) * f];
      const r = this.visibility(t, margin);
      if (r === 1) return t;
      if (r === 0) {
        if (f > bestF) {
          best = t;
          bestF = f;
        }
        f += step;
      } else f -= step;
    }
    return best;
  }
}

/** Per-frame scene geometry, in draw order. */
export interface SceneGeometry {
  /** char-room-sel quads: 10 floats per vertex (x, y, z, r, g, b, a, u, v, layer). */
  roomSel: number[];
  /** Far-style fills (α 0.1), then outlines (α 0.9, 2 px). */
  tris: ColorTris;
  /** Off-screen arrows (char-arrows atlas), world anchors. */
  arrows: FontVerts;
  /** Path end points (round), world anchors. */
  points: FontVerts;
  pathQuads: ColorTris;
  /** Name labels, screen anchors in physical px (y down). */
  names: FontVerts;
  /** Tokens (stage 80), back to front; empty with the boxes. */
  tokens: TokenQuad[];
}

/** A name or a mark's label before it is laid out: the middle of its room in the picture (CSS px, y down), or its arrow's; how far up from there it stands. */
export interface SceneLabel {
  text: string;
  color: RGBA;
  x: number;
  y: number;
  up: number;
  /** By an arrow at the edge: its room is out of the picture. */
  edge: boolean;
  room: Vec3;
  mark: boolean;
}

export interface SceneContext {
  map: MapData;
  view: View;
  /** Canvas size in CSS px, device pixel ratio. */
  w: number;
  h: number;
  dpr: number;
  font: FontMetrics | null;
  /** Screen.corner. */
  corner?: number;
  /** False: another points to the characters outside the picture, and names them (the desktop app). Marks have their arrows all the same. */
  pointers?: boolean;
  /** Lays the names and labels out in its own way (the desktop app); without it they stand over their rooms. */
  say?: ((labels: readonly SceneLabel[], out: FontVerts) => void) | null;
}

type V2 = readonly [number, number];

class CharBatch {
  readonly g: SceneGeometry = {
    roomSel: [],
    tris: new ColorTris(),
    arrows: new FontVerts(),
    points: new FontVerts(),
    pathQuads: new ColorTris(),
    names: new FontVerts(),
    tokens: [],
  };
  private readonly lines = new ColorTris();
  private readonly labels: SceneLabel[] = [];
  private readonly counts = new Map<string, number>();
  private readonly screen: Screen;

  constructor(private readonly ctx: SceneContext) {
    this.screen = new Screen(ctx.view, ctx.w, ctx.h, ctx.corner);
  }

  private key(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }
  reserve(x: number, y: number, z: number): void {
    const k = this.key(x, y, z);
    this.counts.set(k, (this.counts.get(k) ?? 0) + 1);
  }
  clear(x: number, y: number, z: number): void {
    this.counts.set(this.key(x, y, z), 0);
  }

  /** World units per physical pixel on layer z. */
  private unitsPerPx(z: number): number {
    return 1 / (pxPerRoom(this.ctx.view.zoom, z) * this.ctx.dpr);
  }

  /** drawQuadCommon: FILL (α 0.1 triangles) and/or OUTLINE (α 0.9 2-px lines). */
  private quadCommon(pts: readonly Vec3[], color: RGBA, fill: boolean): void {
    const [a, b, c, d] = pts as [Vec3, Vec3, Vec3, Vec3];
    if (fill) {
      const fc = withAlpha(color, FILL_ALPHA);
      this.g.tris.tri(a, b, c, fc);
      this.g.tris.tri(a, c, d, fc);
    }
    const lc = withAlpha(color, LINE_ALPHA);
    for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]] as const) {
      const seg = vec.sub(q, p);
      if (vec.len(seg) < 1e-6) continue;
      const n = perpendicularNormal(vec.normalize(seg));
      lineQuad(this.lines, p, q, CHAR_LINE_WIDTH * this.unitsPerPx(p[2]), lc, n);
    }
  }

  private arrow(centre: Vec3, degrees: number, color: RGBA, fill: boolean): void {
    // d / a-c \ b, rotated about the centre.
    const r = (degrees * Math.PI) / 180;
    const cs = Math.cos(r);
    const sn = Math.sin(r);
    const t = (p: V2): Vec3 => [centre[0] + p[0] * cs - p[1] * sn, centre[1] + p[0] * sn + p[1] * cs, centre[2]];
    this.quadCommon([t([-0.5, 0]), t([0.75, -0.5]), t([0.25, 0]), t([0.75, 0.5])], color, fill);
  }

  private screenArrow(pos: Vec3, degrees: number, color: RGBA, fill: boolean): void {
    const r = (degrees * Math.PI) / 180;
    const cs = Math.cos(r);
    const sn = Math.sin(r);
    const s = MARGIN * this.ctx.dpr;
    const corners = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([u, v]) => {
      const x = u * 2 - 1;
      const y = v * 2 - 1;
      const f = fill ? 0.5 : 0;
      return [u * 0.5 + f, v * 0.5 + f, s * (x * cs - y * sn), s * (x * sn + y * cs)] as const;
    });
    this.g.arrows.quad(pos[0], pos[1], pos[2], color, corners);
  }

  /** A script mark on one room (ADR 0057); `arrow`: point to it when off view. */
  drawMark(x: number, y: number, z: number, color: RGBA, alpha: number, arrow: boolean): void {
    if (alpha <= 0.01) return;
    const centre: Vec3 = [x + 0.5, y + 0.5, z];
    const p = MARK_PAD;
    const pts: Vec3[] = [
      [x - p, y - p, z],
      [x + 1 + p, y - p, z],
      [x + 1 + p, y + 1 + p, z],
      [x - p, y + 1 + p, z],
    ];
    const [a, b, c, d] = pts as [Vec3, Vec3, Vec3, Vec3];
    const fc = withAlpha(color, 0.35 * alpha);
    this.g.tris.tri(a, b, c, fc);
    this.g.tris.tri(a, c, d, fc);
    const lc = withAlpha(color, alpha);
    for (const [u, v] of [[a, b], [b, c], [c, d], [d, a]] as const) {
      const n = perpendicularNormal(vec.normalize(vec.sub(v, u)));
      lineQuad(this.lines, u, v, CHAR_LINE_WIDTH * this.unitsPerPx(z), lc, n);
    }
    if (pxPerRoom(this.ctx.view.zoom, z) < MARK_DOT_BELOW) {
      const h = MARK_DOT / 2;
      this.g.points.quad(centre[0], centre[1], centre[2], lc, [
        [-4, 0, -h, -h],
        [-3, 0, h, -h],
        [-3, 1, h, h],
        [-4, 1, -h, h],
      ]);
    }
    if (!arrow) return;
    if (!this.screen.roomVisible(x, y, z, MARGIN / 2)) {
      const cc = this.screen.centre();
      const deg = (Math.atan2(centre[1] - cc[1], centre[0] - cc[0]) * 180) / Math.PI;
      this.screenArrow(this.screen.proxy(centre, MARGIN), deg, lc, true);
    }
    const layerDiff = z - this.ctx.view.layer;
    if (layerDiff !== 0) this.arrow([centre[0], centre[1], this.ctx.view.layer], layerDiff > 0 ? 90 : 270, lc, true);
  }

  /** A mark's label above its first room. */
  drawMarkLabel(x: number, y: number, z: number, text: string, color: RGBA): void {
    this.drawName(x, y, z, text, color, true);
  }

  drawCharacter(x: number, y: number, z: number, color: RGBA, fill: boolean, far: boolean): void {
    this.drawPointers(x, y, z, color, fill);
    this.drawBox(x, y, z, color, fill, far);
  }

  /** The off-screen arrow and the other-layer arrow of a character. */
  drawPointers(x: number, y: number, z: number, color: RGBA, fill: boolean): void {
    const centre: Vec3 = [x + 0.5, y + 0.5, z];
    const layerDiff = z - this.ctx.view.layer;
    if (this.ctx.pointers !== false && !this.screen.roomVisible(x, y, z, MARGIN / 2)) {
      const c = this.screen.centre();
      const deg = (Math.atan2(centre[1] - c[1], centre[0] - c[0]) * 180) / Math.PI;
      this.screenArrow(this.screen.proxy(centre, MARGIN), deg, color, fill);
    }
    if (layerDiff !== 0) this.arrow([centre[0], centre[1], this.ctx.view.layer], layerDiff > 0 ? 90 : 270, color, fill);
  }

  /** A token's character: its pointers, and a count in the room as a box would (the labels stack the same). */
  drawTokenCharacter(x: number, y: number, z: number, color: RGBA, fill: boolean): void {
    this.drawPointers(x, y, z, color, fill);
    const k = this.key(x, y, z);
    this.counts.set(k, (this.counts.get(k) ?? 0) + 1);
  }

  /** The tokens of a room, back to front (token-layout.ts). */
  drawTokens(x: number, y: number, z: number, list: readonly RoomToken[], arc: boolean): void {
    layoutRoom(this.g.tokens, list, x, y, z, pxPerRoom(this.ctx.view.zoom, z), arc);
  }

  private drawBox(x: number, y: number, z: number, color: RGBA, fill: boolean, far: boolean): void {
    const k = this.key(x, y, z);
    const already = this.counts.get(k) ?? 0;
    this.counts.set(k, already + 1);
    let deg = 0;
    if (already !== 0) {
      deg = already * MAGIC_ANGLE;
      fill = false;
    }
    const r = (deg * Math.PI) / 180;
    const cs = Math.cos(r);
    const sn = Math.sin(r);
    const t = (px: number, py: number): Vec3 => {
      const dx = px - 0.5;
      const dy = py - 0.5;
      return [x + 0.5 + dx * cs - dy * sn, y + 0.5 + dx * sn + dy * cs, z];
    };
    const corners: V2[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    if (far) {
      this.quadCommon(corners.map(([u, v]) => t(u, v)), color, fill);
      return;
    }
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [u, v] = corners[i]!;
      const p = t(u, v);
      this.g.roomSel.push(p[0], p[1], p[2], color[0], color[1], color[2], color[3], u, v, L256.charRoomSel);
    }
  }

  drawPath(from: Vec3, path: readonly Vec3[], color: RGBA): void {
    if (path.length === 0) return;
    const verts = [from, ...path].map((p): Vec3 => [p[0] + 0.5, p[1] + 0.5, p[2]]);
    for (let i = 0; i + 1 < verts.length; i++) lineQuadSafe(this.g.pathQuads, verts[i]!, verts[i + 1]!, PATH_LINE_WIDTH, color);
    const e = verts[verts.length - 1]!;
    const h = PATH_POINT_SIZE / 2;
    this.g.points.quad(e[0], e[1], e[2], color, [
      [-4, 0, -h, -h],
      [-3, 0, h, -h],
      [-3, 1, h, h],
      [-4, 1, -h, h],
    ]);
  }

  drawName(x: number, y: number, z: number, text: string, color: RGBA, mark = false): void {
    const fm = this.ctx.font;
    if (!fm || text === '') return;
    const centre: Vec3 = [x + 0.5, y + 0.5, z];
    let at: [number, number] | null;
    let vOff: number;
    const edge = !this.screen.roomVisible(x, y, z, MARGIN / 2);
    if (edge && !mark && this.ctx.pointers === false) return;
    if (!edge) {
      at = this.screen.project(centre);
      const top = this.screen.project([centre[0], centre[1] + 0.5, z]);
      vOff = at && top ? Math.hypot(at[0] - top[0], at[1] - top[1]) + 2 : 10;
    } else {
      at = this.screen.project(this.screen.proxy(centre, MARGIN));
      vOff = 15;
    }
    if (!at) return;
    if (this.ctx.say) {
      this.labels.push({ text, color, x: at[0], y: at[1], up: vOff, edge, room: [x, y, z], mark });
      return;
    }
    const stack = (this.counts.get(this.key(x, y, z)) ?? 1) - 1;
    const dpr = this.ctx.dpr;
    layoutText(
      fm,
      {
        x: at[0] * dpr,
        y: (at[1] - vOff) * dpr - stack * fm.lineHeight,
        z: 0,
        text,
        fg: textColor(color),
        bg: withAlpha(color, 0.6),
        center: true,
      },
      this.g.names,
    );
  }

  /**
   * The room whose box is open (ADR 0218): an edge of light round its
   * square, dark outside it so that it is seen on snow too, a soft glow,
   * and the room a little lighter. As wide in px at every zoom.
   */
  drawOpen(x: number, y: number, z: number): void {
    const px = 1 / pxPerRoom(this.ctx.view.zoom, z);
    const half = Math.max(0.5, OPEN_LEAST * px);
    const at = (r: number, i: number): Vec3 => [x + 0.5 + (i === 1 || i === 2 ? r : -r), y + 0.5 + (i > 1 ? r : -r), z];
    const { tris } = this.g;
    const band = (from: number, to: number, a: RGBA, b: RGBA): void => {
      for (let i = 0; i < 4; i++) {
        const k = (i + 1) % 4;
        const [p, q] = [half + from * px, half + to * px];
        for (const [r, corner, c] of [[p, i, a], [p, k, a], [q, k, b], [p, i, a], [q, k, b], [q, i, b]] as const) tris.vert(at(r, corner), c);
      }
    };
    tris.quad(at(half, 0), at(half, 1), at(half, 2), at(half, 3), withAlpha(OPEN_LIGHT, 0.2));
    band(1, 9, withAlpha(OPEN_GLOW, 0.5), withAlpha(OPEN_GLOW, 0));
    band(0.8, 2.6, withAlpha(OPEN_DARK, 0.85), withAlpha(OPEN_DARK, 0.5));
    band(-1, 1, OPEN_LIGHT, OPEN_LIGHT);
  }

  finish(): SceneGeometry {
    this.ctx.say?.(this.labels, this.g.names);
    this.g.tris.data.push(...this.lines.data);
    return this.g;
  }
}

/** The edge of light round the room whose box is open; its square is never less than so many CSS px from its middle. */
const OPEN_LEAST = 7;
const OPEN_LIGHT = rgb(0xfff6df);
const OPEN_GLOW = rgb(0xffcc33);
const OPEN_DARK = rgb(0x0a0805);

const colorOf = (c: number): RGBA => rgb(c & 0xffffff);

/** Whether `scene` draws tokens in `view` (stage 80 §7): tokens on, not the far style, at least TOKEN_MIN_PX a room on the view's layer. */
export function drawsTokens(scene: Scene, view: View): boolean {
  return !!scene.tokens && view.zoom > CHAR_FAR_ZOOM && pxPerRoom(view.zoom, view.layer) >= TOKEN_MIN_PX;
}

/** A character's token in its room: the muted ring and the arc's colour by the tone. */
function roomToken(face: TokenFace | null, color: number, t: SceneTokens): RoomToken {
  const [r, g, b] = ringRgb(color & 0xffffff);
  const hp = face && t.hp && face.hp !== null && face.hp < 1 ? Math.max(0, face.hp) : -1;
  return { face, ring: (r << 16) | (g << 8) | b, hp, arc: hp < 0 ? 0 : t.colors[vitalTone(hp)] };
}

/** Builds the frame's character geometry (MapCanvas::paintCharacters). */
export function buildScene(scene: Scene, ctx: SceneContext): SceneGeometry {
  if (drawsTokens(scene, ctx.view)) return buildTokenScene(scene, scene.tokens!, ctx);
  const map = ctx.map;
  const b = new CharBatch(ctx);
  const far = ctx.view.zoom <= CHAR_FAR_ZOOM;
  const pos = (r: number): Vec3 => [map.x[r]!, map.y[r]!, map.z[r]!];
  const valid = (r: number | null): r is number => r !== null && r >= 0 && r < map.roomCount;
  const you = valid(scene.room) ? scene.room : null;

  // Script marks first, under the group and the player (ADR 0057).
  if (scene.open !== undefined && valid(scene.open)) b.drawOpen(...pos(scene.open));
  for (const mk of scene.marks ?? []) {
    const color = withAlpha(colorOf(mk.color), 1);
    let arrows = 0;
    for (const r of mk.rooms) {
      if (!valid(r)) continue;
      const [x, y, z] = pos(r);
      b.drawMark(x, y, z, color, mk.alpha, mk.arrows && arrows++ < MARK_ARROWS);
    }
    const first = mk.rooms.find(valid);
    if (mk.label && first !== undefined && mk.alpha > 0.01) {
      const [x, y, z] = pos(first);
      b.drawMarkLabel(x, y, z, mk.label, withAlpha(color, mk.alpha));
    }
  }

  const drawGroup = () => {
    const drawn = new Set<number>();
    for (const m of scene.members) {
      if (!valid(m.room)) continue;
      const [x, y, z] = pos(m.room);
      const color = colorOf(m.color);
      b.drawCharacter(x, y, z, color, !drawn.has(m.room), far);
      if (m.room !== you) b.drawName(x, y, z, m.text, color);
      drawn.add(m.room);
    }
  };

  if (you !== null) {
    const [x, y, z] = pos(you);
    b.reserve(x, y, z);
    drawGroup();
    b.clear(x, y, z);
    const color = colorOf(scene.color);
    b.drawCharacter(x, y, z, color, true, far || !scene.located);
    b.drawPath(
      [x, y, z],
      scene.path.filter(valid).map(pos),
      color,
    );
  } else {
    drawGroup();
  }
  return b.finish();
}

/**
 * The token form of buildScene (stage 80 §7): the marks, arrows, path and
 * labels as there, the boxes as tokens, the characters of a room as one
 * fan (you first when located there, else the first member).
 */
function buildTokenScene(scene: Scene, t: SceneTokens, ctx: SceneContext): SceneGeometry {
  const map = ctx.map;
  const b = new CharBatch(ctx);
  const pos = (r: number): Vec3 => [map.x[r]!, map.y[r]!, map.z[r]!];
  const valid = (r: number | null): r is number => r !== null && r >= 0 && r < map.roomCount;
  const you = valid(scene.room) ? scene.room : null;

  if (scene.open !== undefined && valid(scene.open)) b.drawOpen(...pos(scene.open));
  for (const mk of scene.marks ?? []) {
    const color = withAlpha(colorOf(mk.color), 1);
    let arrows = 0;
    for (const r of mk.rooms) {
      if (!valid(r)) continue;
      const [x, y, z] = pos(r);
      b.drawMark(x, y, z, color, mk.alpha, mk.arrows && arrows++ < MARK_ARROWS);
    }
    const first = mk.rooms.find(valid);
    if (mk.label && first !== undefined && mk.alpha > 0.01) {
      const [x, y, z] = pos(first);
      b.drawMarkLabel(x, y, z, mk.label, withAlpha(color, mk.alpha));
    }
  }

  // Rooms in the order their first character came; you lead your room.
  const rooms = new Map<number, RoomToken[]>();
  const located = you !== null && scene.located;
  if (located) rooms.set(you, []);
  const drawGroup = () => {
    const drawn = new Set<number>();
    for (const m of scene.members) {
      if (!valid(m.room)) continue;
      const [x, y, z] = pos(m.room);
      const color = colorOf(m.color);
      b.drawTokenCharacter(x, y, z, color, !drawn.has(m.room));
      if (m.room !== you) b.drawName(x, y, z, m.text, color);
      drawn.add(m.room);
      let list = rooms.get(m.room);
      if (!list) rooms.set(m.room, (list = []));
      list.push(roomToken(t.members.get(m.id) ?? null, m.color, t));
    }
  };

  if (you !== null) {
    const [x, y, z] = pos(you);
    b.reserve(x, y, z);
    drawGroup();
    b.clear(x, y, z);
    const color = colorOf(scene.color);
    if (located) {
      b.drawTokenCharacter(x, y, z, color, true);
      rooms.get(you)!.unshift(roomToken(t.self, scene.color, t));
    } else b.drawCharacter(x, y, z, color, true, true); // not located: the far marker, as today
    b.drawPath([x, y, z], scene.path.filter(valid).map(pos), color);
  } else {
    drawGroup();
  }
  for (const [r, list] of rooms) {
    const [x, y, z] = pos(r);
    b.drawTokens(x, y, z, list, t.hp);
  }
  return b.finish();
}
