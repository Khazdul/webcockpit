# The atlas: which land a room lies in (track `atlas`)

The map file says nothing of zones for 26 786 of its 30 074 rooms, and the app is not to be locked to one map file. So the app has an atlas of its own:
`map3d/atlas.ts` finds each room's land when a map is loaded, `map3d/atlas-lands.ts` has a sheet for each land (who builds, walls, roof, rock, caves, woods,
ground, ruin, light), which any style of drawing may read. `World.atlas`; `landOf`, `folkOf`, `landAt`.

**How a room finds its land** (`Atlas.how`), the strongest first, on the bundled map:

| | rooms |
|---|---|
| MUME's area in the map file (a road's area says nothing: `the Old East Road` runs through eight lands) | 2447 |
| anchors: rooms everybody's map has, by MUME's number, else by name and text (`atlas-anchors.ts`) | 2838 |
| the room's own name ("Bag End") | 2150 |
| what is written on the map beside it | 238 |
| what its description speaks of, when others near say the same | 814 |
| spread from those, along the ways and to neighbours; rivers, mountains and wood edges are dear to cross | 21519 |
| none: a plain look by its terrain | 68 |

Of the rooms, 2873 lie in a border (more than a fifth of the land next to it), 367 are a long way from any evidence.
A house may be another people's than its land's (`folk`): by the names of the rooms under one roof.

**Another map file.** Nothing goes by coordinates. Tried in `tests/atlas.test.ts` with maps made of the bundled one, the share that gets the same land: moved
100 %, in another order 99.7 %, without areas and numbers 97 %, also with other texts and no marks 76 %, the east alone 99.8 %, 10 000 rooms walked from Bree
without areas 97 %. Every third room, with hardly a way between: 64 % say that they do not know. With nothing known in it: all plain, no error.

**Cost:** 80 to 115 ms at load, in slices of at most 4 ms (Node, on the laptop; up to 190 ms when other work has the machine).

**To change something:** a name that belongs to one land: `places` (also said by a description near it: `heard`). A stretch that is wrong: a line in `BY_HAND` in
`tools/map3d/atlas-anchors.mjs`, then run it (it points rooms out by place in the bundled map; the app gets only their numbers and hashes). Run it also when the
bundled map is replaced, and look at the lands after.

**Who uses it:** `earth.ts` (`deep`: a land under the mountains; the Endless Stair and the dwarves' mines are rock again) and `grow.ts` (golden, old and dark woods,
mixed where two lands meet; Fangorn is dark now). `halls.ts` does not: the owner has approved the halls, and they are found before the atlas.

**Not in the map:** Annúminas, Lake Evendim (only spoken of), "Loggen" (nearest: the Log Jam in the Anduin, 457,-116, and the Logging Trail in Bree-land, 240,-89).
Aman and the Ainur's garden, where the map has rooms outside the game, are lands of their own.

**What MUME says in play** (GMCP `Room.Info` has `id` and `area`): worth keeping, not built. A small table, MUME's number to area, saved beside the map, would be the
strongest evidence, grow by itself where one walks, and settle borders and unknown rooms. It would also show area names that the bundled map has never seen. The
areas of roads would have to be left out as now.
