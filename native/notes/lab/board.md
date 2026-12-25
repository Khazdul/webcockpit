# The board (track `board`)

Today's map as a finely made board game: the chosen tileset on pieces with a thickness, walls and doors that stand, on a table. From 2026-12-24.

**What it does** (`core/map3d/`)
- `board-parts.ts`: from the map to parts (pieces, walls and doors, signs, beads, shafts, stairs, hatches, cords), 16 x 16 rooms at a time. What a room
  shows is asked of the flat map's own code (`src/map/render/rooms.ts` `visitRoom`), so the two tell the same.
- `board-shaders.ts`: how each kind of part looks. Shadows and dark corners are worked out from the walls beside; there is no shadow map.
- `board.ts`: what it is made of (slate, iron and brass: the owner's choice of three; wood and a plain one are in git at a2aba584) and the drawing.
- A door stands between two posts; a hidden one is a striped piece of the wall without posts. Down is a shaft, up is stairs, a door there a hatch.
- Rooms that belong together far apart have a cord; those of one's own room are brighter. Floors below lie on the table, dim; those above are a faint grid.
- Fog of war: table, pieces and walls go into the same dark banks (`fogged`), signs and cords go out. It has the one look, also when ink is chosen.
- For every style: `Style.heightOf` (a room's own height), `Style.stepped` (the layers' cloth lies in steps), `Frame.cloth` (signs on top of the layers),
  `StyleHost.tiles`; names on all layers, how a door is locked after its name, and people's names over the tokens, never over each other.
- A seam in the web client's `src/map/render/{renderer,webgl}.ts`: the loaded tiles can be read. Nothing changes there.

**Try it**
1. `tools/lab-build.sh`
2. `LAB='{"map":{"style":"board"}}' tools/lab-shot.sh <steps> out.png`, or Settings, Mapper: Map, Board.
3. Any tileset: the board takes the one that is chosen.
4. The right button turns it; the compass turns it back.
5. `goto terrain cavern 40` on the stand-in, and the layers Aggressive mobs and Hidden doors.

**Cost** (Iris Xe, on mains)
- In the app (`--trace`, the pane some 1000 x 840 dots, two layers lit, the wheel turning): 62 turns of the map's thread a second, median 6.5 ms, nine of ten
  under 14, the longest 21. Nothing moves: the map is gone from the trace.
- In `look.mjs` at 1700 x 1100 dots with the camera moving, medians: 7.3 ms in Bree with layers, way and pins, 7.5 with fog, 3.7 in Moria, 7.0 far out.
- Getting ready: 0.2 to 1.0 s by the machine's load, mostly 5 ms at a time; the flat map shows meanwhile. The table's shader is compiled in one step that
  cannot be split: 90 to 170 ms in the browser. In the app the longest hold of the map's thread in the first five seconds was 125 ms, whatever caused it.

**Not done**
- The middle of a cord from one's own room is thin over light tiles.
- Under 10 px a room the tiles are busy; a plainer piece far out might be calmer.
- Rooms of floors below show no names, and floors above no signs.
- Tried on the integrated Intel card of this machine only.

**Next, if the owner likes it**: calmer far out; a piece that rises a little under the mouse.

## Its weather

`board-weather.ts` (GLSL and what drives it; what has come of the weather is the Landscape's `Weather`, `land/weather/state.ts`). Rain: slate and
tiles darker, a film that shows the sky and the lantern, pools (`pool`) with rings where drops fall. Snow: in the joints, along the tiles' edges, on
the walls, as drifts by the pieces' feet. Fog: mist low on the table (`misted`, less with height), thinner about the player; `boardLight` lifts the
light from above in fog by day, or the shared light would make the board darker. Rooms with a roof, signs and the middle of a tile are left alone.
Pictures asked for: 15 a second while rain falls and a room is over 22 px, else none.
