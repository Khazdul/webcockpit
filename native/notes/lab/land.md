# Track `land`: the map in 3D, and the landscape

What it does. The map as a land one looks down on (`core/map3d/`, ground: `ground3d.md`): mountains, woods by region (Lórien golden,
Mirkwood dark, pines on the heights), rivers that run where the map says, roads, towns with a house a room, houses that open
when one is in them (near by: `art-c.md`), sun, moon, weather, the player's lantern. The game's hour and weather give the light. Unmapped land is a sea of mist.
As a map: the ways out as arrows round the token (gold; brown a door, violet a hidden one, blue up and down), painted signs of its own (below)
on discs by kind (blue water, brown shop, red danger, violet guild, green stable and coach): below 74 CSS px a room one a room and only
the important ones, all from there on or under the mouse. Caves are low rock from outside, cut open and lit when one is in one; in a cave or a house
the world outside darkens (`uOutside`). From afar the heights grow up to 2.7 times (`Style.lift`) and the great names show.

The land lives (`land/live.ts`), near the player's eye only (from 13 CSS px a room): smoke from chimneys and camps that leans with the wind, clouds' shadows over
the fields in fair weather, water that glitters most under a low sun, a flock of birds over a wood now and then, flags on inns, mills whose sails turn,
fish rings, camp fires, glow-worms at night, windows that are lit at dusk and go out one by one (a few stay). Snow lies while it falls in the game; the land
has no seasons (the owner). With Weather off nothing of this is there and the water is still.

By the water and under the rock (`land/crossing.ts`, read out of the map; pure): a bridge where a way goes from land to land with water beside (a room named
so, or a road with water on both sides), of stone (one vault; the great old ones three) or of wood by its name; the river goes on under it and one walks on it (`Style.rise`). Trees and bushes keep off the water, whose edge the shader bends (`land/shore.ts` has the same sums). Boats ride where the map
has a boat or a ferry, or the room is a dock or a pier, and the water is right beside; Bucklebury Ferry is a ferry, not a house. In caves fires burn where the
name or the text says so and torches hang where it says so or the map has the room as lit; not those the text calls burnt out, empty or old.

Try it:
1. Settings, Mapper, Map: "Landscape" (1 to 4 s; the map shown goes on living meanwhile, then they fade over).
2. Walk; wheel from a house to all of Middle-earth; drag to pan.
3. Right button (or Shift) and drag: turn and tilt. The compass, bottom right: north again.
4. Go into the inn in Bree, and into a cave. Come back at dusk and at night.
5. Bree in the evening for smoke and windows; "A Mill Yard" for the sails. Settings, Weather off: all still.

Cost (Iris Xe, mains, some other work on the machine, `tools/map3d/look.mjs` with `bench`, from call to finished picture, median):
pane 1700x1100: 5 ms at 44 px a room, 8 at 20 (12 tilted low), 11 at 8, 19 for the whole land. Full screen 3456x2160: 12, 24, 26, 24 ms (with
the machine fully busy with builds up to 43); there the land is drawn with 4.4 million dots at most and made larger, names and tokens sharp. A still picture: no
frames; 12 a second with water in it, 15 with smoke, up to 30 while birds or sails are there.
With the living land: 3 to 5 ms in a pane 1000x828, 12 in full screen 3432x2112 (11 without).

In the app (stand-in's world, to the finished picture): pane median 4 to 8 ms, worst mostly 8 to 20; full screen 16 to 23, worst 26 to 35 (52 as it opens).
Getting ready, from the choice: first start 3.0 to 3.7 s, second 1.0 to 1.8 s (before: up to 11 and 6 s, of which 3.6 s and more at a stand). The longest hold
of the map's thread: 10 to 16 ms on a quiet machine, 25 to 30 on a very busy one, 40 once; the first frame of the land 27 to 35 ms. What is left over 8 ms
is single calls to the driver (a large picture made, its smaller copies) that cannot be cut. Parchment: 1.4 s, longest 7 to 9 ms; board: 1.2 s, 8 ms.
The drawing card's driver keeps compiled shaders on disk itself, so the app keeps none; the world's own work is under a second in slices, so nothing is kept for it either.
Memory on the card by reckoning:
about 130 MB, all let go when the look is left.

Checked: types, unit tests (`tests/map3d.test.ts`), the web's map tests, the app on the stand-in's world (walking, wheel, turning, compass, a shop entered).
`tools/scenes.mjs`: `play` differs as it did before this track, `settings` by the Notices tab.

Not done, or not looked at:
- Rooms on other layers (248) are hidden below the ground or plain slabs above it.
- Latency of the text while the ground is painted is not measured.
- The way, pins, layers, fog and tokens of a group are looked at in the app; a script's marks only in the tool.
- The hour, the moon, rain, snow and fog of the game are followed (tried in the app: clear, rain, snow, fog, sunset, night, a full moon and none). Until the client knows the game's date
  the light goes by what the game says of the sun and the moon (`core/heard-sky.ts`), as the sky behind the text does; before it has said anything, both have day.
- The map's thread stands still at the start for the map file itself, in every style: unpacking 50 ms, reading and indexing 185 ms, the flat map's meshes 75 ms. They were one stop of 0.31 s; what
  waits is let in between them now. There is no map to see before they are done, so nobody notices; when another map file is chosen the old one stands still for 0.2 s at most. Slicing the reading
  itself would mean a reader in `../src` that stops along the way, for the web client too: not worth it for that.
- Battery: the halved rate is not tried on a machine on battery.
- Decided by the owner (24 Dec): colours A (natural) drawn a bit towards B (dark); caves from outside as low stone with a dark mouth.
- Signs: `../../../src/map/signs.ts` has what each mark of the map says and their order, `../../core/map3d/badges.ts` its family (the disc's colour) and its shape; `symbols.ts` puts them up. They are the
  Landscape's own whatever tileset is chosen: a tile is a small painting for a whole room, and at 15 px nobody could tell one shop from another. The tileset
  rules the flat map; Board and Parchment have signs of their own. A shape has to hold in black and white at 12 x 12 dots (`tests/badges.test.ts` says which two are too alike).
  What a sign means stands in the room's box, with the map's note (search.md, "The room's box"; the owner, 26 December).
- A room with more than three symbols shows three. Trails and notes of the flat map (no ride, sundeath) are not shown.
- The great names find their places by room names; a map with other names has fewer.

Films: `look.mjs` with `film` in a shot (`seconds`, `sky` by the second, `walk`), needs ffmpeg.

- Bridges longer than a room, covered ones (they are houses in the map) and rope bridges over a gully are not made.

**The lag under the mouse (24 Dec).** The map's thread took one message between two pictures. A mouse says 1000 things a second; once a picture took longer than about 15 ms the rest
stood in line, and the map went on turning 3 s after the hand had let go. Now all that waits is heard before a picture is drawn (`app/src/map.rs`, commit 58a570e3, alone, for `main`: its flat map
is quick enough not to show it). `disable_throttling` had no part in it. The picture itself then keeps to 13 ms (`pace.ts`, the budget in `ground3d.md`).

**A map pane dragged larger.** Its frame's sheet is painted some pictures later than the pane has its size, and the map's picture comes one or two later. The core now says with the layout where
the frame will be (`frames`), and the window draws the old one out to it, corners and hood untouched (`gfx.rs` `stretched`); the old map picture lies with its middle in the pane's
middle, and the strip it lacks (10 px a side at a hand's pace) is its own edge mirrored. It holds for floating frames of every pane and for the map in docks.

**The far view (24 Dec).** 2.9 million triangles at 16 notches out, most of them in walls some dots wide; now about 0.5. Three shapes of each kind by distance (`land/rank.ts`), blocks out of
the picture skipped, corners shared. Old and new side by side are the same land; what can be seen: bushes a touch quieter, and between 7 and 10 px a room the peaks a little rounder in a low slant.

**The room grid (24 Dec).** The first landscape (f78a0cf1) had it; "read at a glance" (61284e77) took it down to a sixth outdoors, but for some rooms round the character. Back on the owner's
word, as "Room grid" in Settings > Mapper (`map.grid` in `lab.json`), on from the start since they miss it; no `#map` word, as none of the switches beside it has one. Off: no lines at all, not the faint rest there was.
How far a line is from the ground beside it, CIE lightness (0 black, 100 white), the middle of all room edges in the picture, the Ford by the Bruinen, 43 px a room. "Then": the example's formula in today's land.

| | ground | then: meadow | road | water | now: meadow | road | wood | water |
|---|---|---|---|---|---|---|---|---|
| noon | 49 | **-9.6** | -9.5 | -3.4 | **-9.0** | -8.8 | -9.0 | -9.7 |
| heavy rain, puddles | 29 | -6.4 | -7.7 | -3.0 | -9.8 | -9.5 | -9.4 | -9.5 |
| dense fog | 61 | -3.0 | -3.0 | -1.2 | -8.4 | -8.3 | -8.0 | -8.0 |
| snow that lies | 64 | -9.6 | -9.5 | -3.1 | -8.4 | -8.7 | -8.0 | -9.5 |
| low sun | 19 | | | | +7.9 | +7.7 | +7.9 | +7.5 |
| dusk | 12 | | | | +8.3 | +8.1 | +8.1 | +7.8 |
| full moon | 20 | -5.3 | -7.0 | -1.5 | +7.9 | +7.7 | +7.8 | +7.8 |
| night | 8 | -2.6 | -3.8 | -1.0 | +8.5 | +8.2 | +7.6 | +7.8 |
| night, snow | 30 | | | | +7.5 | +7.6 | +6.9 | +7.8 |

Bare rock -8.6 (Fangorn's hills), caves and tunnels in Moria +7.1. In the owner's picture itself, made smaller, a line is 2.6 to 5.5 darker than what lies 4 to 6 dots beside it (another measure, read against itself only).
Minus: darker than the ground. By day dark, in the dark light; between them, a short while at dusk, some stretches are the one and some the other. 1.15 CSS px wide at every zoom; fainter from 27 px between
the lines and gone at 9, else it is a hatching. A line is there when either side of it has a room. Walls, hedges and doors already show which edges are closed, so the lines do not tell it.
Cost: none that is seen. Full screen, charging, card free, by turns: turning 64 to 67 pictures a second near, 64 to 66 at 10 notches out, 63 to 65 at 16, on and off alike (12 to 16 ms behind); the wheel 58 to 62.

**The grey land and its rim (25 Dec).** Land without rooms is grey, softly from the rooms' edge on, and the rooms lie on top of it with a thin worn rim: "D1+6", which the owner chose of ten sketches
(pictures `land/34` to `52`; the others are on `native/lab-edge-sketch`). `land/grey.ts`; the switch "Grey out land without rooms" in Settings > Mapper and `#map grey on|off` (`map.grey` in `lab.json`), on from the
start, half a second to come and go. To see it: Bree by day and at night, the wood's edge at Bruinen Moor, the snow over Moria, fog of war on.
- It goes on the colour as the screen has it, so it tells at every hour. By day a step darker and with less of light and dark; at night darker than any room and without colour; in snow a cool grey, a warm one looks like dirt.
  What stands there keeps more of its light and shade. Lamps keep their colour and fall out over the edge.
- The rim is as wide on the screen near and far, and gone where rooms are smaller than some 12 dots. Rounded where a room sticks out. None along water, the shore is an edge itself; open in the middle, with a tongue of
  the room's own ground, where an exit outdoors leads out into the grey.
- It is no sea of mist: that is land one has not seen, blue and drifting, and lies over the grey.
- Cost, full screen 3456 x 2160, by turns with and without, alone on the machine, on mains: 0.3 ms at Bree (15.4 to 15.7), 0.1 at the wood near by (12.5 to 12.6), 0.3 from afar (20.0 to 20.3).
- Not done: from very close (150 px a room) on pale rock the rim is faint. Lowering the ground (D1+4) was begun and taken away on the owner's choice.

Not tried: on battery, on a real screen with the owner's own hand, the map in a window of its own.

Next: smoke and birds on the parchment, drawn.

## Each land its own ground (list, 1)

`land/soil.ts`: the atlas's `ground` and `rock` of a land, four sheets of a cell each, blurred over some three rooms, read
only while the ground is painted (`dusk/paint.ts`): a frame costs nothing for it. Flowers go by the land too (`uFlow`'s alpha).
- Grey means "no rooms here" since the greyed land, so no land may be grey: Dol Guldur is brown and violet with sick yellow
  grass, Isengard warm gravel with worn green, bare rock has lichen and rust in it.
- Roads: on pale ground paler still with a dark verge, on sand and snow trodden dark.
- `node native/tools/map3d/lands.mjs <folder>` measures both over all lands, day, night and fog (CIE Lab, 2 is just seen), and
  ends with 1 under the floors in it, which were set just under what there was when the look was right. Least by day: from the grey 14.0
  (the rock at Moria; Dol Guldur 17.0, was 12.0; Mirkwood 16.5, was 10.7), of a road 17.7 (Moria). It does not see lands with fewer than
  three open rooms, nor woods, which their trees tell.
- Pictures: land/57 (eight lands), land/58 (all, before and after).

## Marshes (list, 5)

`land/lay.ts` tells from a room's words what lies on it beside its terrain; four bits of the cells' fourth byte carry it to the ground's
painting. A marsh (by name, or shallow water in a land of marshes that does not run) is pools and winding channels over about half
of it, moss, sedge and black mud between; peat colours the water, never so grey as the greyed land. Reeds are a kind of `grow.ts`: 5 to 8 clumps
a room at its rim, two along other shores whose text has reeds, none under 24 px a room; they sway. Not made: dead stumps, and more
valley mist (a marsh is water in every cell, and so has already the most there is). Picture: land/59.

## Tilled land (list, 8)

Also `lay.ts`: a field is tilled only when its words say so (wheat, turnips, pipe-weed, cultivated, vineyard ...) or when it lies within two
rooms of a farm in a farmed land, and then by blocks; most of the map's "fields" are grass and stay so. Fields that hang together have
one crop and rows one way (three a room, painted: no cost a picture); vines and fruit trees stand on their rows and keep out of the ways. Corn is
always gold: the map has no seasons. A scarecrow or shocks now and then. Picture: land/60.

## What parts two rooms (list, 14)

`lay.ts` `edgeOf`: open ground with no way through has an edge as its land makes it: a whole hedge in farmland, a bank of turf on downs, heath and
stony ground (both dusk/yards.ts, with none, one or two gorse on the bank), tall grass and one bush on prairie and dry grass, else two or
three bushes of uneven size where there were five alike. Walls and fences along lanes are as they were. Picture: land/61.

## Snow near by (list, 17)

- dusk/ground.ts: what is painted as snow (light, and bluer than earth is) loses most of the warmth of the light: white in the sun, blue in
  the shade. The picture's own tone (`film`) is warm in the light, so the snow is drawn bluer than it is to look.
- dusk/paint.ts: rock breaks through the high snow in layers and where it is steep; red rock is no longer orange.
- grow.ts: in the mountains four stones of three sizes lie in a heap where a cell is steep, one where it slopes, hardly any where it is
  smooth. About as many as before. Picture: land/62.

## Left out, and waiting

- Each land its own air (list, 13): the atlas's light, a third of it, in sky and mist. Tried and left out: before and after could not be told apart.
- The grey from afar: a sketch for the owner, picture land/63. A as now; B half as grey under 12 px a room; C mountains and woods keep 60 %
  of their colour at every distance. One number chooses; the code is no part of the lab yet (`work/land-grey-afar.patch` beside the pictures).

## Sawn flaps by the water, mended

A shore was read as an open way, so the grey held back there and ended straight at the cell's corner; the cell across the corner did not know of the
water. Now a shore is -1 in `edgeOf` (no rim, no tongue), the corner has a bit of its own (`CORNER_WET`), and water in the rock has a rim as rock has.
tests/grey-land.test.ts has `edgeOf` in numbers and goes over every border between two cells on the map: 1160 cuts without the corner's bit, none with it.

## What it costs

A picture at 3456 x 2160, 60 px a room, on mains, the same tree with and without reeds, fields, hedges, banks and the snow's light (measure.sh,
two rounds, the last cut short): farmland 16.2 -> 17.1 ms, the Redhorn pass 16.2 -> 16.2, Midgewater no difference beyond the noise (15.9-19.4 without,
16.9-17.3 with). The soils are painted once and were in both, so their share is not measured; they are worked out when the map loads, 100-140 ms in steps of at most 4 ms.

## Birds and the small life of towns (`land/small.ts`, drawn by `live.ts`)

- Birds were all one kind, 0.3 of a room to a wing. Now a bird of prey 0.235,
  goose 0.21, gull 0.17, crow 0.145, pigeon 0.095: gulls where there is water,
  a bird of prey alone over mountains, else crows or geese in a wedge. As
  seldom as before and only where they flew before. Over grey land they are grey.
- Five things by day in towns: washing that swings on its line (it was still, among
  the houses' own shapes; now it hangs in men's yards too), weathercocks on one
  roof in six, pigeons from a roof every 24 s, leaves and dust over paved
  squares, sparks from the chimney of a smithy or a shop of arms.
- Left out, tried on paper: signs, shutters and a well's rope are 4 px at the
  opening zoom.
- In rain and snow and at night: washing is in (each line at an hour of its own),
  no pigeons, no leaves. Cocks turn always; smithies work in rain too.
- None asks for a picture (`asks` in `Life.place`): they go along with the smoke's
  66 ms, and where nothing else moves they stand still.
- Towns' streets are paved from side to side; the trodden road there is only a
  shade now.
- Cost at rest, Bree at the opening zoom, 3456 x 2160, on mains, two runs each: 20 pictures a second before and after; busy 34-35 %
  before, 36-37 % after; a picture of the air 3.0 -> 3.1-3.2 ms. (An earlier series was too noisy to say: 26-30 before, 35 after.)

## The one exception by name: Moria's First Hall and Durin's Way (`land/hall.ts`, `PAVED`)

The map calls these 33 rooms caverns; the owner wants them as paved halls (2026-12-25). They are known by their names (`First Hall of Moria`,
`Durin's Way` with its `Bend in Durin's Way`), and no third is added without the owner's word.

- Only the Landscape: `World.inside` still says cave, so doors, hidden ways, stairs, signs and the other looks are as they were.
- The floor is one all the way. No torch hangs where the room's words say that it is dark or that its lanterns are broken.
- With another map file: a room that has the name is paved, one that has lost it is a cave like the rest, and nothing breaks.
  `tests/halls.test.ts` fails when no room has the names any more: then `PAVED` follows the new names or goes.

## Half as grey from afar (the owner's answer B)

- `greyDeep` in land/grey.ts: down to 36 px a room all of the grey (the map opens at 44), from 11 px on half of it, evenly by the zoom's
  logarithm between: seven notches of the wheel, at most 0.12 of the grey in one. A number set for each picture, nothing looked up.
- The ground, what stands on it and the birds share it; the sea of mist is as it was.
- The rim is as strong as before. The shadow at the rooms' edge grows a little as the grey lets go, for snow and night, where the colours
  tell least. Under about 5 px a room there is no rim to see, as before; there colour alone tells.
- Pictures land/68 (Lothlorien) and 69 (the Shire), before and after at four distances.

## Under the open sky though the game says indoors (`open-sky.ts`)

The game calls a ship's deck, a ferry, a castle's yard or a garden "indoors", so the land went dark round them and had no weather. `underSky` is
the one rule for the Landscape, Board and Parchment alike: ships and ferries (never below deck, a cabin or a hold), flets, boughs, the Swan, and what
the map draws in the open (`open.ts`) unless its own words tell of a roof. `styled.ts` asks it once a room and gives the light of outdoors
(`skyAt` in `light.ts`). What the game says stays for all else: the sky behind the text goes on as before. On a flet the Landscape no longer steps back.
Two that the map draws in the open stay dim: the covered bridge over Loseithel, and the Flowery Terrace, whose words name the roof beside it.
