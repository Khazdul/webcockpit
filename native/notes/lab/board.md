# The board (track `board`)

Today's map as a finely made board game: the chosen tileset on pieces with a thickness, walls and doors that stand, on a table. From 2026-12-24.

**What it does** (`core/map3d/`)
- `board-parts.ts`: from the map to parts (pieces, walls and doors, signs, beads, shafts, stairs, hatches, cords), 16 x 16 rooms at a time. What a room
  shows is asked of the flat map's own code (`src/map/render/rooms.ts` `visitRoom`), so the two tell the same.
- `board-shaders.ts`: how each kind of part looks. Shadows and dark corners are worked out from the walls beside; there is no shadow map.
- `board.ts`: what it is made of (slate, iron and brass: the owner's choice of three; wood and a plain one are in git at a2aba584) and the drawing.
- A door stands between two posts; a hidden one is a piece of the wall with violet in its seams, without posts. Down is a shaft, up is stairs, a door there a hatch.
- Rooms that belong together far apart have a cord; those of one's own room are brighter. They begin on Near; from 14 to 7 px a room they fade, and their ends never grow.
- **Other layers** lie in the one board (`topsOf`): what is under the land is a pit in it, what is over it a block 0.3 higher. One sees the land and the layer one is
  on; the land is dimmed (0.39 of its light from below, 0.55 from above), its pieces are left out where that layer has a room (`replaced`, by `cellsOf`), its names
  stay, quieter; it dims and brightens in 0.4 s as one goes down or up. Layers above the land are a faint grid while one is on the land.
- **Walls give way** (`givesWay`): one that stands before a floor sinks as one looks lower, so that at most a tenth of a room is hidden behind it, softly as one
  turns; the last one behind, with no room beyond it, keeps its height. The shadows on the pieces sink with them.
- **Signs** are enamel plates with a brass rim let into the pieces (`inlay`; the pictures are the Landscape's, badges.ts), turned to the eye: up to three in a room,
  whole and apart (`signsAt`: in a row that turns, or in fixed places off the stairs in the north-east and the shafts in the south-west). They grow out from 28 px a room,
  never half seen; under that the first alone, and only what matters under 15. No riding is a small cross cut in the south-east corner, seen from some 30 px.
  Of the tileset's own pictures of these only the streams are left. Arrows of one-way connections end along the edge, off the signs.
- A door only one of its rooms knows of is a door on both sides. Two rooms that name the same door have its name once (labels.ts, every map in 3D).
- **Weather from afar**: the table is one quiet colour (`plain`), and no snow lies in the joints; near, walls keep a dark cap in snow.
- **Joints** between open rooms are lit flat under some 50 px: their round edges crawled as dashes while one turned.
- What lies on a piece is drawn nearer the eye by a hundredth of a room along the line of sight (`lying`), never through a wall.
- **The table** ends in a raised rim outside its brass lines, with the dark of the room beyond.
- **At night** lanterns burn on the posts of doors, with a pool of light on both sides, and inns and shops have a warm floor (`FLOOR`); a death trap's is dark red at every hour.
- Under 34 px a room the shared marks for up and down (stair-signs.ts, `Look.stairs` a number) stand where the stairs and shafts are too small: by the zoom, not by how
  far off a room is, and smaller from some rooms away.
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
- In `look.mjs` at 1716 x 1056 with the camera moving, dry, by turns with the board before the signs, the other layers and the weather (ca068d9a), medians in ms, now / before:
  Bree at 60 px a room 8.5 / 7.6, at 30 11.1 / 10.1, at 6.8 12.0 / 10.2; Moria 8.2 / 7.4; Old Forest 9.3 / 10.3; below ground, where the land is drawn too, 8.8 / 6.2.
  The slowest of a hundred is 16.7 at most. At rest it asks for no pictures in dry weather.
- `pool` and `drift` (board-weather.ts) are four noises a dot: never reckon them where the weather does not ask for them; it cost 2 ms on a dry day.
- The weather (2026-12-25, look.mjs at 3456 x 2160, 44 px a room, the camera moving, two rounds): dry 9.6 to 10.3 ms a picture, rain 14.2, snow 11.5,
  fog 12.5; at rest only rain asks for pictures, 13 a second. Pools and rings are worked out only where they are, which did not show in the rain's time while moving.
- The same at 1716 x 1056 (two rounds, on mains, medians in ms), Bree at 60 / 30 / 6.8 px a room and Moria at 30: dry 8.3 / 11.0 / 11.6 and 10.9,
  snow 10.2 / 14.1 / 14.9 and 14.1, rain 11.8 / 16.6 / 16.2 and 17.0. At rest snow asks for no pictures, rain for 13 to 14 a second. After that the rain was made
  cheaper from far out (no pools, rings or noise where they are not seen: the pictures are the same); not measured since.
- Getting ready: 0.2 to 1.0 s by the machine's load, mostly 5 ms at a time; the flat map shows meanwhile. The table's shader is compiled in one step that
  cannot be split: 90 to 170 ms in the browser. In the app the longest hold of the map's thread in the first five seconds was 125 ms, whatever caused it.

**Not done**
- The middle of a cord from one's own room is thin over light tiles.
- Tried on the integrated Intel card of this machine only.

**Next, if the owner likes it**: calmer far out; a piece that rises a little under the mouse.

## Signs, names, arrows

- `look.signsAt` tells where the plates are, by the same sums as the shader `inlay`: change both. No name lies on one; a death trap's has 3 px more. The signs of one's
  own room stand round the token (`look.own`), and its plates are left out.
- The arrows at the token (overlay.ts `warningOf`, all looks in 3D): to a death trap red with a bar, a fall orange and cut in two; not told of a room that the fog hides.
- `tests/signs-free.test.ts` looks at every death trap and every way of the map.

## Its weather

`board-weather.ts` (GLSL and what drives it; what has come of the weather is the Landscape's `Weather`, `land/weather/state.ts`). Rain: slate and
tiles darker, a film that shows the sky and the lantern, pools (`pool`) with rings where drops fall. Snow: in the joints, along the tiles' edges, on
the walls, as drifts by the pieces' feet. Fog: mist low on the table (`misted`, less with height), thinner about the player; `boardLight` lifts the
light from above in fog by day, or the shared light would make the board darker. Rooms with a roof, signs and the middle of a tile are left alone.
Snow lies by what is under it (`lies`, board-shaders.ts): even on fields, on the light side of hills and mountains, thin in woods, whose joints have hardly any.
Pictures asked for: 15 a second while rain falls and a room is over 32 px, else none.
