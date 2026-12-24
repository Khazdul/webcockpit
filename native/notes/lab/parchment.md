# The parchment (track `parchment`)

The map as a chart drawn by hand on an old sheet, in a lantern's light. A quick sketch, from 2026-12-24.

**What it does** (`core/map3d/parchment/`)
- `index.ts`: the sheet (nearly flat, folded, worn at the edge, on a dark table), and in its fragment shader all that is ink: walls, doors (red;
  hidden ones dashed), roads (two lines near, one red from afar), shores, hatching around houses and in the rock. Lines keep their width in px at every scale.
- `pen.ts`: peaks, hills, trees, houses, towns and a compass rose, drawn once by a pen that shakes a little, on the processor (no pictures in files).
- `marks.ts`: where they stand, for three scales (under 7 px a room, 7 to 16, above). Never over a road, a river or a room's front; nothing stands in a cave.
- Caves are run-out ink with light lines (`rockOf`); the rest of the sheet darkens inside. The player is a seal of wax, the way red dots. Names are ink.
- Unrolled, the ink comes from where one stands (1.9 s, only when the style is chosen).
- For every style: `Style.look` (letters, the way's and the ring's colour, the seal), and `Style.height` now also carries tokens, the way and the names.

**Try it**
1. `tools/lab-build.sh`
2. `LAB='{"map":{"style":"parchment"}}' tools/lab-shot.sh <steps> out.png`, or choose the style in the app.
3. The wheel all the way out: the whole sheet. Between 7 and 16 px a room the mountains are at their best.
4. The right button turns it.
5. `goto #16873` on the stand-in: Moria.

**To play by** (the second round)
- `signs.ts`: 28 signs drawn by the same pen (skull, guilds, bed, shops, quest, claws, key, water, herbs and so on), the most important first and from
  afar, the rest nearer or under the mouse; never under 17 px, always turned to the eye, light on cave ink. They keep to the fog of war.
- Names that lie mostly on cave ink are written in light letters (`Look.dark`, `Look.pale`).
- Exits that lead elsewhere: where they are many (the Old Forest) only those near the character; the whole way, in red, for the room one stands in and
  the one under the mouse (`Frame.over`).
- Every floor has a plan of its own; the ground shows faintly beneath it. The map has few: -1 (180 rooms), 1 (61), 2 (2). Moria and Goblin-town are on the ground's.

**Cost** (Iris Xe, on mains, other builds running): 700 x 500 at two dots a px about 4 ms a frame (`look.mjs`); 1700 x 1100 dots 4 to 8 ms in the first round.
Not measured as a frame rate in the app's window. A picture where nothing moves asks for no frames (`look.mjs` says `restless` if one does).
Getting ready is cut into some thousands of steps, taken for 3 ms at a time. The least of eight runs for each, on a loaded machine: under 5 ms, but for two
that come once a start: the noise's picture (4.5 to 5.5 ms) and the sheet's title (5 to 7 ms). The longest stop seen in those runs was 8 to 16 ms, with the load in it.
**The shared `worldOf` (`world.ts`) is still one step of about 150 ms**, for every style, when one is chosen
or a map loads.

**Not done**
- Peaks and trees stand only on the ground's floor.
- At a change of scale the drawings sink to a quarter and rise again; somebody who stops just there sees them low.
- What the signs mean is not told anywhere but in the room's card; a legend may be wanted.
