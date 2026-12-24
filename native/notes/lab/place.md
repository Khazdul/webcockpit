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

## The text comes first

What stands round one out of doors keeps under a low ceiling behind the lines (`MOST` and `quiet` in `sky2/glsl.ts`), and the engine holds all
light behind the text down. `tools/sky-sheet.mjs` fails when a word keeps under three quarters of its contrast.

## Try it

    #weather town night    (forest mirkwood shire mountains river underwater field)
    #weather cave          (house): the sky goes, the map dims; #weather alone gives the game's back
    #weather demo places   some of them in turn
