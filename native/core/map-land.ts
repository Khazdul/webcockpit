// In which land the room lies that the character has come to: the map's thread says it (map.ts), for the scenery (zone-settle.ts). The atlas is
// the map's own (map3d/atlas.ts), which a map in 3D has made or reads from the disk; for one that is never drawn so it is made here, after a while and in slices.

import type { MapData } from '../../src/map/model';
import { type Atlas, LANDS, PLAINS } from './map3d/atlas';
import { some, type Slow } from './map3d/slow';
import { underRock } from './map3d/under-rock';
import { atlasNow, atlasSlowly, insideNow } from './map3d/world';
import type { RoomLand } from './zone-settle';

/** So long a map in 3D has for it; a slice, and what lies between two, ms. */
const WAIT_MS = 6000;
const SLICE_MS = 4;
const REST_MS = 12;

/** Which rooms lie in the rock, by map. */
const ROCK = new WeakMap<MapData, Uint8Array>();
function* known(map: MapData): Slow<Atlas> {
  const atlas = atlasNow(map) ?? (yield* atlasSlowly(map));
  if (!ROCK.has(map)) ROCK.set(map, yield* underRock(map, insideNow(map)!));
  return atlas;
}
const ready = (map: MapData): Atlas | null => (ROCK.has(map) ? atlasNow(map) : null);

export interface LandHost {
  /** `land`: null while nobody knows. */
  say(at: RoomLand | null): void;
  later(fn: () => void, ms: number): void;
}

export class MapLand {
  private map: MapData | null = null;
  private room = -1;
  private going = false;
  /** Told of in the log. */
  private wrong: MapData | null = null;
  constructor(private readonly h: LandHost) {}

  /** The character has come to a room of the whole map. */
  here(map: MapData, room: number): void {
    const another = map !== this.map;
    [this.map, this.room] = [map, room];
    const atlas = ready(map);
    if (atlas) return this.tell(atlas);
    // (With the atlas there already it is a few slices more.)
    if (another || !this.going) this.wait(map, null, atlasNow(map) ? REST_MS : WAIT_MS);
  }
  private wait(map: MapData, work: Slow<Atlas> | null, ms: number): void {
    this.going = true;
    this.h.later(() => {
      if (map !== this.map) return;
      const own = work ?? known(map);
      try {
        if (some(own, SLICE_MS)) return (this.going = false), this.tell(ready(map)!);
      } catch (e) {
        // (The next room asks again; the scenery goes by the area's name.)
        this.going = false;
        if (this.wrong !== map) console.error('the land of a room:', e instanceof Error ? e.message : e);
        this.wrong = map;
        return;
      }
      this.wait(map, own, REST_MS);
    }, ms);
  }
  private tell(atlas: Atlas): void {
    const { map, room: r } = this;
    if (!map || r < 0) return;
    const land = atlas.land[r]!, id = (l: number): string | null => (l < PLAINS ? null : LANDS[l]!.id);
    this.h.say({ land: id(land), next: id(atlas.next[r]!), blend: atlas.blend[r]!, x: map.x[r]!, y: map.y[r]!, ...(ROCK.get(map)![r] ? { rock: true } : {}) });
  }
}
