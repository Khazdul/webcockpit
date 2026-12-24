# The board (track `board`)

Today's map as a finely made board game: the chosen tileset on pieces with a thickness, walls and doors that stand, on a table. From 2026-12-24.

**What it does** (`core/map3d/`)
- `board-parts.ts`: from the map to parts (pieces, walls and doors, signs, beads, shafts, stairs, hatches, cords), 16 x 16 rooms at a time. What a room
  shows is asked of the flat map's own code (`src/map/render/rooms.ts` `visitRoom`), so the two tell the same.
- `board-shaders.ts`: how each kind of part looks. Shadows and dark corners are worked out from the walls beside; there is no shadow map.
- `board.ts`: the materials (`LOOKS`: slate and iron, wood and brass, plain) and the drawing. Slate is the default.
- A door stands between two posts; a hidden one is a striped piece of the wall without posts. Down is a shaft, up is stairs, a door there a hatch.
- Rooms that belong together far apart have a cord; those of one's own room are brighter. Floors below lie on the table, dim; those above are a faint grid.
- Fog of war: table, pieces and walls go into the same dark banks (`fogged`), signs and cords go out. It has the one look, also when ink is chosen.
- For every style: `Style.heightOf` (a room's own height), `Style.stepped` (the layers' cloth lies in steps), `Frame.cloth` (signs on top of the layers),
  `StyleHost.tiles` and `material`; names on all layers, how a door is locked after its name, and people's names over the tokens, never over each other.
- A seam in the web client's `src/map/render/{renderer,webgl}.ts`: the loaded tiles can be read. Nothing changes there.

**Try it**
1. `tools/lab-build.sh`
2. `LAB='{"map":{"style":"board"}}' tools/lab-shot.sh <steps> out.png`, or Settings, Mapper: Map, Board; the row under it is the material.
3. Any tileset: the board takes the one that is chosen.
4. The right button turns it; the compass turns it back.
5. `goto terrain cavern 40` on the stand-in, and the layers Aggressive mobs and Hidden doors.

**Cost** (Iris Xe, 1700 x 1100 dots, on mains, in `look.mjs`, the camera moving; medians at a load of 10): 4.7 ms near, 6.4 at zoom 0.3, 7.2 at zoom 0.08,
9.6 with two layers lit. The longest single one was 29 ms. Not measured as a frame rate in the app's window. Nothing moves: no frames are asked for.
Getting ready: 0.2 to 1.0 s by the machine's load, some 5 ms at a time; the flat map shows meanwhile. The longest single step is compiling the table's
shader, about 50 ms in the browser, once when the board is chosen (it cannot be split; not measured in the app). Its other shaders are compiled at the
same moment, which is not in that number.

**Not done**
- The middle of a cord from one's own room is thin over light tiles.
- Under 10 px a room the tiles are busy; a plainer piece far out might be calmer.
- Rooms of floors below show no names, and floors above no signs.
- Tried on the integrated Intel card of this machine only.

**Next, if the owner likes it**: the answer on slate, wood or plain (then the other two can go); calmer far out; a piece that rises a little under the mouse.
