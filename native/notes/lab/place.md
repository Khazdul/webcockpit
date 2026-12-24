# The place one is in (track `place`)

**Behind the text** (`sky2/passes/ground.ts`, Weather on): the weather goes on out of doors, with a town's lit windows and smoke, a wood
(Mirkwood dark, the Shire green), ridges, light on water, and under water its own light. Road and field are as before.

**Under any roof** (cave, tunnel, Moria, inn, smial, orc hole) there is nothing but the app's own dark ground. The owner, after an evening in
the pictures of caves and houses: "does not look good at all; the weather's effects go away instead". Those pictures, the mouse, the smoke
rings and the hanging bat are gone from the code (they are in the history before 24 Dec).

- In and out is one calm fade of 1.8 s (`SkyState.roof`, 0 to 1). Out again the sky then comes in its own time.
- At 1 no pass is asked or drawn but those with `inside`: what befalls the character (stunned, dying) and the irons when a level is gained. So a
  roof costs nothing.
- It is by the place, not by the game's weather: also a cave where the game still gives rain is dry.
- A place counts when it has lasted 1.1 s and stays at least 4 s (`place-settle.ts`), so running through doors changes nothing. Asleep or stunned
  keeps what was.

**The map dims** what is under the sky when one is under a roof, outwards from the character; in a cave a lamp lights the rooms near one. The flat
map does it itself (`map-render/under.ts`), the maps in 3D get the settled place in `SkyNow.place`. It does so with Weather off too.

## Halls in the rock (the map)

The map says "indoors" of a cottage and of Durin's guardrooms alike. `map3d/halls.ts` (pure, 0.03 s at a map's making) tells them apart and
`World.inside` has the class `HALL` beside `BUILDING` and `CAVE` (`inRock` for either); every style may use it. A room scores by its name, area and
words, by the caves and the sky it leads to, then by its fellows; rooms of a floor that hang together are mostly made one kind, and where no
cave is near nothing is mixed. A road, a square or water that only roofed rooms lead to is in the rock too.

- In (about 1360 of 2850 indoor rooms, and some roads): all of Moria with its roads, Goblin-town, the dwarves' halls in Ered Luin, smials, the
  Barrow-downs, mines, crypts, the tunnels under Tharbad.
- Out: farms, inns, towns, towers (Durin's Tower on the peak too), and castles whole, with a gloomy wing or not (435,-128).
- Doubtful: Ost-in-Edhil under the ground (285,-200) is half open city, half hall; "Dark Road" (434,-127) beside the castle is a hall; the cellars
  of a house are houses unless named for the rock; rooms out of the game about (0,-100) go either way.

`land/hall.ts` says how one looks: from outside low rock with dark mouths and no doors; when one is in there, open from above, with a floor of
dressed stone (dark, pale or grey by its words; one name, one floor), straight walls, pillars in great halls and along roads, and torches where
the words have them and here and there where somebody lives. A smial has boards and walls of clay. The map knows the rock itself
(`StyledRenderer.rock`), so the cave's light comes also where MUME says "indoors". The parchment inks a hall as it does a cave; the board is unchanged.

**What lies over it** (`map3d/earth.ts`, `World.earth`, by room; `inside` stays as it is, so inside nothing differs): 0 rock; `MOUND` a hobbit's
hole (Bag End, Brandy Hall, those in Bree), from outside a green mound, rooms side by side one hill, with a round door, round windows and a chimney
(`TONE.turf`, the kinds `mound` and `hole`, `doorOf` in `land/hall.ts`); `COVERED` a cellar, crypt, sewer or tunnel in a town or a field: the ground goes on over it.
By what is drawn within three rooms: hills, mountains or other natural caves mean rock. Moria, Goblin-town and wild caves stay rock. About 80 rooms
are mounds and 900 covered; a few natural caves that hang together with cellars are covered too. The parchment draws both like buildings.

Cost: 1 to 2 ms more a frame in the thick of Moria (5.6-6.7 to 7.4 ms at 1800 x 1280). Look: `tools/map3d/look.mjs` at "The Royal Antechamber", or in
the lab's stand-in `goto The Royal Antechamber`. Stairs: `ground3d.md`, "Up and down". Not done: furniture.

## The text comes first

What stands round one out of doors keeps under a low ceiling behind the lines (`MOST` and `quiet` in `sky2/glsl.ts`), and the engine holds all
light behind the text down. `tools/sky-sheet.mjs` fails when a word keeps under three quarters of its contrast.

## Try it

    #weather town night    (forest mirkwood shire mountains river underwater field)
    #weather cave          (house): the sky goes, the map dims; #weather alone gives the game's back
    #weather demo places   some of them in turn
