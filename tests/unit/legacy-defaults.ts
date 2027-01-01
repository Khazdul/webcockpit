// The defaults before ADR 0078 (new-user defaults), for tests written
// against them: one right-dock lane with Character and the four shared
// panes (ADR 0023), the map's auto float, DejaVu Sans Mono 15, bold as
// weight only, every built-in pane framed and no script pane entries.
import {
  DEFAULT_PANE_DESIRED,
  DEFAULT_SIDE_DOCK_SIZE,
  DOCKED_BY_DEFAULT,
  type DockId,
  type DockPane,
  type DockState,
  EVEN_SHARE_DESIRED,
  type FloatPane,
  type LayoutModel,
  PANE_IDS,
  defaultMapFloat,
  defaultMapSearchFloat,
  defaultStatsFloat,
} from '../../src/layout/types';
import { legacyDock } from '../../src/settings/migrate';
import { LEGACY_MAPPER, type Settings, defaultSettings } from '../../src/settings/types';

/** A dock as the lanes model wrote it (ADR 0064, ADR 0067): what `lanesDock` takes. */
export interface LanesDock {
  lanes: { size: number; panes: DockPane[] }[];
  head?: DockPane[];
  tail?: DockPane[];
}

/**
 * A dock written as lanes and spans (ADR 0064, ADR 0067), as the tracks
 * it migrates to (ADR 0179 "Old data", `legacyDock`): one lane is one
 * track, lanes without spans are tracks, lanes with spans are one track
 * with a split. For tests written against the lanes model.
 */
export function lanesDock(d: LanesDock, dock: DockId = 'right'): DockState {
  return legacyDock(dock, d.head ?? [], d.lanes, d.tail ?? []);
}

/** The default layout before ADR 0078 (with the Statistics float every layout has since ADR 0109). */
export function legacyLayout(): LayoutModel {
  return {
    docks: {
      left: { tracks: [] },
      right: {
        tracks: [
          {
            size: DEFAULT_SIDE_DOCK_SIZE,
            items: DOCKED_BY_DEFAULT.map((id) => ({
              id,
              desired: id === 'character' ? DEFAULT_PANE_DESIRED.character : EVEN_SHARE_DESIRED,
            })),
          },
        ],
      },
      top: { tracks: [] },
      bottom: { tracks: [] },
    },
    floating: [defaultMapFloat(), defaultStatsFloat()],
  };
}

/** The default settings before ADR 0078. */
export function legacySettings(): Settings {
  const s = adr0078Settings();
  // The input colour is Steel, the default until 2026-11-12. These settings carry today's version,
  // so it reads as a choice of Steel and is kept (settings stored before version 6 move to Amber
  // once: ADR 0035's addendum, tests/unit/settings.test.ts).
  s.appearance = { ...s.appearance, font: 'dejavu', size: 15, boldBright: false, inputColor: 'steel' };
  const panes = {} as Settings['panes'];
  for (const id of PANE_IDS) panes[id] = { ...s.panes[id], border: true };
  s.panes = panes;
  s.layout = legacyLayout();
  return s;
}

// The defaults of ADR 0078 (before ADR 0092), for tests written against
// them: Character over Group | Timers (20 cells each), then Comm and UI
// (ADR 0078 also had the pane bar last, removed by ADR 0111); the map and
// the Map search pane floating at the game pane's top-right corner; every
// built-in pane on, the weather off and the MMapper tileset on the default
// dark grey.

/** `DEFAULT_SHARE` of ADR 0078. */
export const ADR0078_SHARE = { lanes: 81, comm: 211, ui: 31 } as const;
/** `DEFAULT_LANE_SIZE` of ADR 0078: 40 cells in all. */
export const ADR0078_LANE_SIZE = 20;

/** A whole layout as the lanes model stored it (settings before version 11). */
export interface LanesLayout {
  docks: Record<DockId, Required<LanesDock>>;
  floating: FloatPane[];
}

/** The default layout of ADR 0078 as it was stored then: lanes and spans (ADR 0064, ADR 0067). */
export function adr0078Stored(): LanesLayout {
  const empty = (): Required<LanesDock> => ({ lanes: [], head: [], tail: [] });
  return {
    docks: {
      left: empty(),
      right: {
        lanes: [
          { size: ADR0078_LANE_SIZE, panes: [{ id: 'group', desired: ADR0078_SHARE.lanes }] },
          { size: ADR0078_LANE_SIZE, panes: [{ id: 'timers', desired: ADR0078_SHARE.lanes }] },
        ],
        head: [{ id: 'character', desired: DEFAULT_PANE_DESIRED.character }],
        tail: [
          { id: 'comm', desired: ADR0078_SHARE.comm },
          { id: 'ui', desired: ADR0078_SHARE.ui },
        ],
      },
      top: empty(),
      bottom: empty(),
    },
    floating: [defaultMapFloat(), defaultMapSearchFloat()],
  };
}

/** The default layout of ADR 0078, as the tracks it migrates to (ADR 0179): one 40-cell track with a split. */
export function adr0078Layout(): LayoutModel {
  const s = adr0078Stored();
  return {
    docks: { left: { tracks: [] }, right: lanesDock(s.docks.right), top: { tracks: [] }, bottom: { tracks: [] } },
    floating: s.floating,
  };
}

/** The default settings of ADR 0078. */
export function adr0078Settings(): Settings {
  const s = defaultSettings();
  s.panes.character = { ...s.panes.character, on: true };
  s.panes.ui = { ...s.panes.ui, on: true };
  // Spells (timers) was on until ADR 0183 turned it off for new users.
  s.panes.timers = { ...s.panes.timers, on: true };
  // (And with it the character effects, as `migrateWeather` reads such a record, ADR 0217.)
  s.weather = { ...s.weather, enabled: false, body: false };
  s.mapper = { ...s.mapper, ...LEGACY_MAPPER };
  // (The Map search pane was placed for every new user, and off, until ADR 0219.)
  s.panes['mapsearch/main'] = { on: false, color: 'black', border: true, glass: true };
  s.layout = adr0078Layout();
  return s;
}
