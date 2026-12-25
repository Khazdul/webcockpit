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
- `signs.ts`: signs drawn by the same pen (skull, guilds, bed, shops, quest, claws, key, water, herbs and so on), the most important first and from
  afar, the rest nearer or under the mouse; never under 17 px, always turned to the eye, light on cave ink. They keep to the fog of war.
- Names that lie mostly on cave ink are written in light letters (`Look.dark`, `Look.pale`).
- Exits that lead elsewhere: where they are many (the Old Forest) only those near the character; the whole way, in red, for the room one stands in and
  the one under the mouse (`Frame.over`).
- Every floor has a plan of its own; the ground shows faintly beneath it. The map has few: -1 (180 rooms), 1 (61), 2 (2). Moria and Goblin-town are on the ground's.

**At night** (`candle.ts`; the owner: "a little, as in candlelight")
- By day nothing has changed. As `light.night` grows (`core/map-light.ts`, the clock or what the game has said of the sun) the paper sinks to a warm, dim light,
  warmest about the character and a little darker towards the edges. In a cave the same candle, three quarters of it, by day too.
- Dusk and dawn take 9 s at least (30 frames a second meanwhile), with the game's date known the minute that the sky takes. A cave's candle comes in under 2 s.
- The light goes back to the picture's middle, gliding, when the character is dragged out of it.
- The ink is blacker for it, thin strokes stronger; on cave ink the light lines are warmer and not weaker. Names, the way and the ring follow by `Look.tone`.
- Contrast between ink and paper (WCAG, in tiles of 100 dots, the middle one, day and night): Bree near 3.3 and 3.1, far 2.3 and 2.3, the whole land 2.4 and 2.3,
  with a way and pins 2.9 and 3.0, in Moria the light lines 3.0 and 3.0. The paper has some 80 % of its light.
- The flame stirs by about 2 %, drawn four times a second when all else is still (3 to 4 frames asked for, 4 ms each), on the battery twice and
  calmer, with Weather off never. A frame costs 0.4 to 1 ms more than by day (4 ms).

**Cost** (Iris Xe, on mains, other builds running): 700 x 500 at two dots a px about 4 ms a frame (`look.mjs`); 1700 x 1100 dots 4 to 8 ms in the first round.
Not measured as a frame rate in the app's window. A picture where nothing moves asks for no frames (`look.mjs` says `restless` if one does).
The weather's cost (2026-12-25, look.mjs at 3456 x 2160, 44 px a room, the camera moving): dry 9.5 to 9.8 ms a picture, rain 11.8, snow and fog as dry; at rest only rain
asks for pictures, 8 a second.

Getting ready is cut into some thousands of steps, taken for 3 ms at a time. The least of eight runs for each, on a loaded machine: under 5 ms, but for two
that come once a start: the noise's picture (4.5 to 5.5 ms) and the sheet's title (5 to 7 ms). The longest stop seen in those runs was 8 to 16 ms, with the load in it.
**The shared `worldOf` (`world.ts`) is still one step of about 150 ms**, for every style, when one is chosen
or a map loads.

**Not done**
- Peaks and trees stand only on the ground's floor.
- The unrolling and the candle have not been looked at as film (the film tool begins at second 60).
- Trees and houses are the ground floor's only, also when one sees the ground faintly from another.

## After the reviewer (2026-12-25)

Each fault in the reviewer's list was looked up in the code first. What there is now:
- **Water** runs on under what crosses it (`crossing.ts`, from the Landscape's own `land/crossing.ts`): bridges of stone and of planks, piers, fords of
  stepping stones, the ferry on its rope. Beside a dry room it keeps to its own cells, and walls and doors lie over it. Four bits in a cell's last number.
- **Each land its own hand** (`hands.ts`, 28 drawings in rows 9 to 12 of the sheet; which one: `houseOf`, `treeOf`, `hillOf`, from the atlas): hobbit holes,
  elven halls, ruins, huts, log halls, doors in the rock, tents, keeps, flets; mallorn, twisted trees, birch; barrows. A building has one house, not one a room.
- **Woods**: trees stand by chance over the rooms' borders, closer in deep wood; never before a wall or under a room's sign.
- **Land that is no room** is only sketched: a finer, browner outline (`Frame.grey`, the Landscape's switch; from 7 to 14 px a room it comes in).
- **Danger** is told once for rooms within two of each other up to 40 px a room, from there in each. Scale, 0.36 of a room.
- **The house one is in** (`enter`: from room to room through what is open) is the only one lit; names over the dark are light by nine points along them.
- **Scales** change by time (0.3 s, 4 % to and fro) and not by where the zoom stands: whoever stops has whole drawings.
- **From afar**: caves are hatched hollows under 6 px, roads soft strokes up to 8. Great names stay on the sheet (`Look.within`).
- **The legend** (`legend.ts`) has the widest empty place there is (`wideEmpty`), whatever the map file.
- **After the second look** (same night): stairs down, hatch and apple are outlines; signs, danger and roads change by ONE scale, the picture's middle;
  a sign's place in its room turns with the eye, so it stands beside the house at any yaw; doors in rooms with a house are drawn once more over it (`doorsOf`);
  names keep off the signs (`Look.signsAt`), and those of one's own room stand round the seal (`own`); hills and peaks by chance like the woods;
  a floor comes over the one before in 0.3 s (the ground is drawn twice meanwhile). The legend has lines too: wall, doors, road, hidden in violet.
- **In the rock** a drop is a ragged lip with strokes down into black, lava a crust with cracks that glow (`../land/peril.ts` says which rooms), a bridge over
  it a bridge; water on cave ink is blue. A flet (`isFlet`) is a round floor of planks, no tree on it. In the cells' third number, bits 4 to 6.
- The drawings shrink or grow towards a change of scale (`grown`), so that a wood has nearly the same trees on both sides of 7 px.
- **Great names** (`Look.fit`): 0.6 of their size in a pane of 550 px, whole from 1100; they slide in from the pane's edge, and wait when their own place is outside.
- **Cost** (`look.mjs`, by turns, alone, mains, 1000 x 700 at 1.6): a frame 5.3 to 7.2 ms, before the night 3.9 to 7.5. Getting ready 1131 against 1004 (quiet pair).
- **Full screen** (3432 x 2112, by turns, alone, mains, the camera moving; the night's last code twice, the code before the night once): wood 10.0 and 10.1 ms (before 8.6), Bree 9.9 (8.4), snow 11.2 and 11.1
  (9.5), Moria in the fog 11.2 and 10.9 (8.4), Moria all known 9.9 and 9.8 (8.6). The slowest single frame 15.7. Getting ready 1221 and 1191 against 989. The moment
  when one scale's drawings give way to the next's (0.3 s, both drawn) is not measured.
- **Ways** (`ways.ts`): the great roads by their terrain, as before; every other road by its exits (`EXIT_FLAG.ROAD`, said by either room): in the wild a broken line that
  bends, in a town light paving. No drawing stands on a trail or before it. From afar streets go first (8 px), then trails (4 px), the great roads stay; a bridge
  or gate with the same road on two sides is part of it there.
  Both this and the next cost 0.2 to 0.9 ms (full screen, by turns, alone but for the first of four): wood 10.5 and 10.8 (without 10.3), Bree 10.7 and 10.5 (9.9), snow 11.8 and 11.9
  (11.0), Moria 11.9 (11.1), the Redhorn 11.1 (10.5); the slowest single frame 14.6. Getting ready as before.
- **What an exit does**, from 15 px, in the room it leads out of: rungs a climb, a red brink a fall, red thorns harm, rings a random or special one, an arrow the
  current. Up and down: the stairs' sign in red (hidden ones stay violet). No-flee is one exit on the whole map, and goes up.
- **Under the fog** a cave's rooms are lit by their own ink only, or their shape is given away.
- **Left**: walls beside a soft shore stand as steps in the water; towns from afar have three drawings; the marks of a search are the green of all styles; loose lines between near lands.
- **The map's layers** are washes of ink (`Look.paper`, `uInk` in `map-render/field.ts`): earthier, gathered at their edge. The other styles as before.
- **Small life**: the ink of a room just entered shines 1.8 s; not with Weather off. (The seal left a faint ring in the room before: the owner found that odd, it is gone.)

## Its weather

`parchment/weather.ts`: nothing falls through the air, the sheet itself takes it. What has come of the weather is the Landscape's own `Weather`
(`land/weather/state.ts`). Rain: drops and what has soaked in are one field, so they run together to patches (hardly near rooms, where signs are read);
the washes and the lines' edges run a little there, and the paper is lifted so that ink reads as in fair weather. Snow: body colour on roofs, upper
edges and open ground, none indoors. Fog: thin paper over what is far from the character; ink a fifth weaker there. Storm: the light bows in gusts;
lightning makes the sheet about 30 % brighter for a moment. Pictures asked for: about 8 a second while it rains, else none more than before.
