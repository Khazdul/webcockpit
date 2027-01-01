// The zones that are drawn, a line each. The others look as they did before there were any.

import { zoneOf } from '../../../../zones';
import { fornost } from './fornost';
import { swanfleet } from './swanfleet';
import { minhiriath } from './minhiriath';
import { midgewater } from './midgewater';
import { barrowDowns } from './barrow-downs';
import { beorn } from './beorn';
import { bree } from './bree';
import { dunland } from './dunland';
import { ettenmoors } from './ettenmoors';
import { isengard } from './isengard';
import { lhun } from './lhun';
import { anduin } from './anduin';
import { brokenRoad } from './broken-road';
import { eregion } from './eregion';
import { fangorn } from './fangorn';
import { lorien } from './lorien';
import { mirkwood } from './mirkwood';
import { misty } from './misty';
import { moria } from './moria';
import { oldForest } from './old-forest';
import { rohan } from './rohan';
import { shire } from './shire';
import { weathertop } from './weathertop';
import { towerHills } from './tower-hills';
import { trollshaws } from './trollshaws';
import { dolGuldur } from './dol-guldur';
import { havens } from './havens';
import { rivendell } from './rivendell';
import type { Zone } from './zone';

const ALL: readonly Zone[] = [
  shire,
  lorien,
  mirkwood,
  misty,
  rohan,
  bree,
  oldForest,
  barrowDowns,
  weathertop,
  trollshaws,
  rivendell,
  ettenmoors,
  moria,
  dunland,
  isengard,
  havens,
  towerHills,
  lhun,
  dolGuldur,
  midgewater,
  fornost,
  swanfleet,
  minhiriath,
  fangorn,
  beorn,
  eregion,
  brokenRoad,
  anduin,
];
export const DRAWN: Readonly<Record<string, Zone>> = Object.fromEntries(ALL.map((z) => [z.id, z]));
/** The zone of a land, if it is drawn. */
export const drawnFor = (land: string | undefined): Zone | null => DRAWN[zoneOf(land ?? null) ?? ''] ?? null;
