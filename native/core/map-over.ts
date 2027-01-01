// The flat map with what is the app's own drawn on it, over the rooms and
// under the characters: the layer that both clients have (the way to a room,
// the pins, what a search found: ../../src/map/render/over.ts), the names of
// the group, the room whose box is open and what the player's room holds.

import type { MapData } from '../../src/map/model';
import type { Scene } from '../../src/map/scene';
import { type View, pxPerRoom } from '../../src/map/view';
import { FlatMap } from './map-render/flat';
import { GroupNames } from './map-render/group-names';
import { KIND, type Mark } from './map-render/marks';
import { badgesOf } from '../../src/map/signs';
import { Symbols } from './map3d/symbols';
import { signSvg } from '../../src/map/pins';
import { OverLayer, inkOf } from '../../src/map/render/over';

type GL = WebGL2RenderingContext;

export class OverMap extends FlatMap {
  private readonly g: GL;
  private rooms: MapData | null = null;
  private own: Pick<Scene, 'room'> & Partial<Pick<Scene, 'members' | 'color'>> = { room: null };
  /** The room the mouse rests on; -1: none. */
  over = -1;
  /** The same, also when it is in the fog: it is lit. */
  shone = -1;
  /** The room of the one whom the view follows; null: the player's own. */
  led: number | null = null;
  private readonly laid: OverLayer;
  private px = { w: 1, h: 1 };

  constructor(gl: GL, ...rest: ConstructorParameters<typeof FlatMap> extends [unknown, ...infer R] ? R : never) {
    super(gl, ...rest);
    this.g = gl;
    this.laid = new OverLayer(gl, (name, size) => host.drawing(signSvg(name), size, size));
    this.sayNames = (labels, out) => {
      const { letters, seen: v, rooms: m } = this;
      if (!letters || !v || !m) return;
      const s = pxPerRoom(v.zoom, v.layer);
      const { w, h } = this.px;
      const { room, members = [] } = this.own;
      const tokens = [...new Set([room, ...members.map((q) => q.room)])].flatMap((r): [number, number, number][] => {
        if (r === null || r < 0 || r >= m.roomCount || m.z[r] !== v.layer) return [];
        return [[w / 2 + (m.x[r]! + 0.5 - v.x) * s, h / 2 - (m.y[r]! + 0.5 - v.y) * s, s < 20 ? s / 2 + (r === room ? 6 : 3) : s * 0.42]];
      });
      // (And the arrows at the edge.)
      for (const q of labels) if (q.edge) tokens.push([q.x, q.y, 14]);
      this.called.lay(letters, s < 20 ? labels.map((q) => ({ ...q, up: Math.max(q.up, s / 2 + 4) })) : labels, { w, h, dpr: this.ratio, s, tokens, ...(this.led === null ? {} : { led: [m.x[this.led], m.y[this.led], m.z[this.led]].join() }) }, out);
    };
  }
  private readonly called = new GroupNames();
  private seen: View | null = null;
  private ratio = 1;
  override setMap(map: MapData | null): void {
    super.setMap(map);
    this.rooms = map;
    this.laid.setMap(map);
    this.own = { room: null };
  }
  override resize(width: number, height: number, dpr: number): void {
    super.resize(width, height, dpr);
    this.laid.resize(width, height, dpr);
    this.px = { w: width / dpr, h: height / dpr };
    this.ratio = dpr;
  }
  override setScene(s: Scene): void {
    super.setScene(s);
    this.laid.setScene(s);
    this.own = s;
  }
  override dispose(): void {
    this.laid.dispose();
    this.badges?.dispose();
    super.dispose();
  }

  /** Over the finished map (and its fog), under the characters: called by map3d/styled.ts. */
  drawOver(v: View): void {
    const m = this.rooms;
    if (m) this.drawLive(this.g, v, this.now(m, v));
    this.laid.draw(v);
  }

  private badges: Symbols | null = null;
  override render(v: View): void {
    this.seen = v;
    this.spot.over = this.over;
    super.render(v);
    this.holds(v);
  }
  /** What the player's room holds, over the edge of the token that hides it. */
  private holds(v: View): void {
    const m = this.rooms;
    const r = this.own.room;
    const s = pxPerRoom(v.zoom, v.layer);
    if (!m || r === null || r < 0 || r >= m.roomCount || m.z[r] !== v.layer || s < 28 || (!m.mobFlags[r] && !m.loadFlags[r])) return;
    if (!this.badges) {
      this.badges = new Symbols(this.g, this.again);
      void this.badges.load();
    }
    const [x, y] = [this.px.w / 2 + (m.x[r]! + 0.5 - v.x) * s, this.px.h / 2 - (m.y[r]! + 0.96 - v.y) * s];
    this.badges.row(this.px.w, this.px.h, x, y, Math.max(7, Math.min(14, s * 0.16)), badgesOf(m.mobFlags[r]!, m.loadFlags[r]!).slice(0, 3));
  }

  /** The room whose box is open is lit, in a frame; and from afar, where a token is only a square, a ring round the player and a dot for each other. */
  private now(m: MapData, v: View): Mark[] {
    const s = pxPerRoom(v.zoom, v.layer);
    const out: Mark[] = [];
    const put = (r: number, kind: number, ink: readonly [number, number, number], a: number): void => void out.push([m.x[r]!, m.y[r]!, m.z[r]!, 0.5, 0.5, kind, 0, ...ink, a, 0, 0]);
    const on = (r: number | null): r is number => r !== null && r >= 0 && r < m.roomCount;
    const far = 1 - Math.min(1, Math.max(0, (s - 15) / 5));
    if (far > 0) {
      const { room, members = [], color } = this.own;
      for (const q of members) if (on(q.room) && q.room !== room) put(q.room, KIND.DOT, inkOf(q.color), far);
      if (on(room) && color !== undefined) put(room, KIND.RING, inkOf(color), far);
    }
    if (on(this.shone) && m.z[this.shone] === v.layer) put(this.shone, KIND.FRAME, [1, 1, 1], 1);
    return out;
  }
}
