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

**Cost** (Iris Xe, 1700 x 1100 dots, on mains, in `look.mjs`): 4 to 8 ms a frame with the camera moving, the forest the dearest; 9 to 25 ms while other builds
loaded the machine. Not measured as a frame rate in the app's window. A picture where nothing moves asks for no frames (`look.mjs` says `restless` if one does).
Getting ready: about 0.5 s in the browser, 1.3 to 2.6 s on a loaded machine; one step (a peak) can take 20 ms, over the 5 ms asked for.

**Not done**
- Which rooms have been seen is not known here: the ink does not flow in room by room (the fog's track could give it).
- Rooms of other layers are drawn on the sheet in place of the ground's, without marks; not looked at closely.
- Room signs of the flat map (shops, water, herbs, mobs) are not drawn. A map to play by would want them, as small ink signs.
- Names in dark ink are weak on cave ink; the maze of the Old Forest is full of small arrows.
- At a change of scale the drawings sink to a quarter and rise again; somebody who stops just there sees them low.

**Next, if the owner likes it**: ink signs for shops and water; light letters over caves; seen rooms from the fog's track.
