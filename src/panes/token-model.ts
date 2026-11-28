// What a token draws, shared by the panes that draw looks as round tokens
// (the Group pane, stage 80 §8; the Comm pane, stage 81 part C; ADR 0174).
// Pure TS: the DOM is token.ts.
//
// - `lookKey`: what a look draws, as a short key (signatures, `data-look`).
// - `knownLook`: a look Comm shows (ADR 0174): yourself, an assignment for
//   the name, a directory row, an NPC's library match. The neutral
//   silhouette (`from: 'unknown'`) and the type icon (`from: 'icon'`) are
//   not known. The rule reads the resolver's answer only (src/looks/
//   resolve.ts is the single source): no rule of its own.
// - `clusterLayout`: several tokens in one round box, in the map's fan
//   language (ADR 0171, src/map/render/token-layout.ts): the whole one at
//   37 % from the top filling 0.7 of the box, the others 0.38 of it along
//   the lower edge at 78 %, a step of at most 1.05 d, at most three, then a
//   `+n` disc. One alone fills the box.
// - `clusterPick`: who is drawn where: the leader whole, the rest in their
//   order, the leader unknown (or not in the list): yourself (the map's
//   rule: you lead your room).

import { FAN_BIG, FAN_BIG_Y, FAN_SHOWN, FAN_SMALL, FAN_SMALL_Y } from '../map/render/token-layout';
import type { Look } from '../looks/resolve';

/** What a look draws, as a short key (signatures, `data-look`). */
export function lookKey(l: Look): string {
  switch (l.kind) {
    case 'lib':
      return `lib:${l.id}`;
    case 'own':
      return `own:${l.id}`;
    case 'pub':
      return `pub:${l.id}`;
    case 'drawn':
      return `drawn:${l.portrait}:${l.portrait === 'neutral' ? '-' : l.sex}`;
    default:
      return 'icon';
  }
}

/** A look that says who the character is: not the neutral silhouette, not the type icon. */
export const knownLook = (l: Look | null | undefined): l is Look => !!l && l.from !== 'unknown' && l.from !== 'icon';

/** A disc in a square box: its centre and diameter, as fractions of the box's side (from the top left). */
export interface Spot {
  x: number;
  y: number;
  d: number;
}

export interface ClusterLayout {
  /** The whole one (the leader). */
  lead: Spot;
  /** The small ones, in order (left to right). */
  small: Spot[];
  /** The `+n` disc, after the small ones, or null. */
  more: Spot | null;
  /** n of the `+n` disc (0: none). */
  moreN: number;
}

/** Where `n` tokens go in one box (`n` ≥ 1), the map's fan (ADR 0171). */
export function clusterLayout(n: number): ClusterLayout {
  if (n <= 1) return { lead: { x: 0.5, y: 0.5, d: 1 }, small: [], more: null, moreN: 0 };
  const rest = n - 1;
  const shown = Math.min(FAN_SHOWN, rest);
  const moreN = rest - shown;
  const slots = shown + (moreN > 0 ? 1 : 0);
  const d = FAN_SMALL;
  const step = Math.min(d * 1.05, (0.98 - d) / Math.max(1, slots - 1));
  const x0 = 0.5 - (step * (slots - 1)) / 2;
  const small: Spot[] = [];
  for (let i = 0; i < shown; i++) small.push({ x: x0 + i * step, y: FAN_SMALL_Y, d });
  const more = moreN > 0 ? { x: x0 + shown * step, y: FAN_SMALL_Y, d } : null;
  return { lead: { x: 0.5, y: FAN_BIG_Y, d: FAN_BIG }, small, more, moreN };
}

/** A character for a cluster: its name (as GMCP has it), whether it is you, and what to draw. */
export interface ClusterMember<F> {
  name: string;
  self: boolean;
  face: F;
}

/** Who a cluster draws: the leader whole, then up to three, then the count of the rest. */
export interface ClusterPick<F> {
  lead: F;
  small: F[];
  more: number;
}

/**
 * The cluster's order: the leader first (`leader`: its name in any case,
 * or `self` for you), the others in `list`'s order. A leader that is not
 * known or not in the list: yourself, else the first. Null for an empty list.
 */
export function clusterPick<F>(list: readonly ClusterMember<F>[], leader: string | 'self' | null): ClusterPick<F> | null {
  if (list.length === 0) return null;
  const want = leader === null || leader === 'self' ? null : leader.toLowerCase();
  let i = leader === 'self' ? list.findIndex((m) => m.self) : want ? list.findIndex((m) => !m.self && m.name.toLowerCase() === want) : -1;
  if (i < 0) i = list.findIndex((m) => m.self);
  if (i < 0) i = 0;
  const rest = list.filter((_, j) => j !== i).map((m) => m.face);
  const small = rest.slice(0, FAN_SHOWN);
  return { lead: list[i]!.face, small, more: rest.length - small.length };
}
