# Track `woods`: the trees of the Landscape

Branch `native/lab-woods` (worktree `../webcockpit-lab-life`). Owns the trees' shapes and places; how they move is art-c's (`land/index.ts`, `sway`).

**Each land its own wood** (`Grown.tree`, by `LANDS[...].woods` and the words of the rooms; `land/woods.ts` has the shapes):

| Wood | Trees |
|---|---|
| dark: Mirkwood, Dol Guldur | `murk`: tall, bent, ragged, blue black; one in seven a dead grey `snag` (one in three on the heights); webs where the rooms tell of webs |
| ancient: Fangorn | `elder`: wide, thick, on roots, with beards of lichen; grey green |
| old: the Old Forest | `gnarl` and oaks in olive, that lean; `willow` along the Withywindle |
| golden: Lórien | as before, pale trunks; the giants are `mallorn` |
| beech, holly, birch, needles | the atlas' words are used now; pines where the rooms' words say so, as before |

**No rows.** The map's rule keeps a room's middle and its ways free, so the trees stand where four rooms meet: that made a lattice of equal bunches. Now each such
corner is of a kind of its own (`Grown.corner`): wood, giant (one of 1.5 to 1.9 with little under it), thicket (young trees) or glade (ferns, perhaps a fallen trunk); glades and thickets keep together
over some rooms (`drift`). No tree is as wide, deep and high as the next, light and dark lie in drifts, each leans a little.
A block's giants come first in its list and its young trees last, so that the canopy stays when fewer are drawn from afar.

**Edges**: in open rooms beside a wood young trees and bushes go out from it. **Under the trees**: ferns (from 22 px a room, grown at 44), fallen trunks,
flecks of sun (`dusk/ground.ts`, two noises that were read already), the morning's mist (`weather/hollows.ts`).

**Crowns**: from 17 px clumps rather than one ball, with the leaf layer of the houses' stuffs on them (tone and slope; no `discard`), so that they are like the leafy ones quite near. The trees one climbs have
leaves near by (`bower`, round the crown in `land/stairs.ts`).

A new kind of tree: `KINDS`, `TREES`, `Wood` and `TONE` in `grow.ts`, its shapes in `woods.ts` (a trio, and the near one with tufts), `HOW` and `TONE` in `index.ts`.
`tests/rank.test.ts` counts the triangles with every tree in them: 964 000 from farthest out, near the bound of a million.

**Tones.** A crown without tufts is multiplied by a tone of its wood's (`part == 1` in `land/index.ts`), so that a wood is as dark at 20 px as at 120: judge a new wood at 22, 45 and 110 px.

**Cost** (Iris Xe, mains, 1728 x 1080 at 2 dots a px, ms a picture, median, two rounds by turns, before / after): Mirkwood 110 px 21.3 / 18.5, 60 px 19.4 / 17.8, 30 px 26.8 / 24.6,
12 px 24.4 / 24.6, 5 px 18.4 / 18.6; Lórien 110 px 15.1 / 14.7, 45 px 19.5 / 20.3, 18 px 28.4 / 28.4. At rest at 30 px: 25 / 24 pictures a second, card busy 68 / 61 %.
Getting ready: 4.5 and 5.6 s / 4.6 and 4.7 s. (Fewer, larger tufts pay for the rest.)
