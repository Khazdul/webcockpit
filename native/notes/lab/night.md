# The night of 25 December 2026: the plan

The owner sleeps; the work goes on until about 09:00, not ready before. Their words: more independent reviews of the Landscape, now also of what could look better (trees
that do not look alive, or that all sway in step); the same for Board, Parchment and Flat, which keep their character but may look better or lack something that plainly adds
function; watch that nothing costs the computer too much; keep only what truly needs the owner for them; spread the work so that the pace is even and high.

## Shifts
1. (from 01:15) The 45 faults of the first review mended; signs; greyed land. Beside it: what could look better on the Landscape; Board reviewed.
2. (about 03:00) What could look better is built; Parchment and Flat reviewed; Board's list built.
3. (about 05:00) Parchment's and Flat's lists built; a second independent round over the Landscape, with other eyes, under ground and above it.
4. (about 07:00) Speed of everything, memory, a last round over all four, mends. Nothing new is begun after 08:00.
5. (about 08:30) One build, checked in the app, installed; pictures; the summary and the few questions.

## Rules
- Nothing is pushed; `main` is not touched; the owner's own app and folders are not touched; the test copy is changed only by `lab-try.sh install`.
- Speed: 60 pictures a second in full screen when turning, near and far. A frame no more than 3 ms dearer than `native/lab` e31e5e48 with everything in; what lives (trees,
  smoke, water) must not make a map at rest dearer than it is: see what it costs at rest, too.
- A locked or dark screen halves frame rates in windows: at night speed is measured in the picture tool (`look.mjs`, by turns), and in the app only with the screen on.
- `/tmp` is small: pictures and work go to `~/.cache/webcockpit-lab-pictures/work/`.
- A reviewer has built nothing of what it reviews and mends nothing.

## Decided by the owner before the night ("all sounds good, go hard")
- Greyed land: D1+6, greyer with a rim round the rooms (the owner, 01:25).
- Flat keeps its look: only clearer and with what it lacks; the web client is not changed.
- Trees in step were an example of what to look for, not something they know to be so.
- Cost: at least 60 pictures a second in full screen when turning; at rest no more than today.

## For the owner in the morning
(filled in during the night)
- Greyed land: the owner chose D1+6 themselves before going to bed (greyer, a rim round the rooms).
- Board starts with connections on Near, not All.
- Flat: should it show hour and weather? My advice: no.
- To measure when quiet: the time to get the Landscape ready, 00e271bf against 27f30751 (signs).
- Landscape: may it show grazing animals that are no mobs? May the Grey Havens have a harbour where the map has no water? (`work/better/list.md` 11 and 21; neither is built.)

- For `main` (0.1.1), a small mend and a release?: with Comm in a window of its own and the cursor in its reply field, going to the main window without a click sends what is typed as a tell (read in the code, not run). A click in the main window avoids it.

- Tell: a pool of water now lies round three ships and ferries where the map has none (Grey Ship 28836, the Anduin ferry 22926, Avallone 18310): goes with the question of Grey Havens' harbour. Private houses changed shape once (now by their place, and stay).

## Log
- 01:20 Running: houses (art-a), mills and bridges (art-b), steps when zooming (art-c), weather (sky), what lies on top (place), signs (parchment), greyed land (land); reviewers: better Landscape, Board, Parchment, Flat.
- 01:15 Greyed land: sketches looked at, D1+4 chosen and handed out to be built.
- 01:22 The owner still awake: all ten sketches of greyed land are on the question page (`r2-gra-mark`); D1+4 is built meanwhile. Merged: what lies on top (cb4d67ed). Signs, weather and mills are on picture and good, merges to come.
- 01:26 The owner chose D1+6 for the greyed land; the builder is told.
- 01:30 Watch: all eleven at work, power on, /tmp 3.9 GB free. Merged: what lies on top, signs, mills and bridges. Parchment's review is written.
- 01:34 Merged: weather and light (28e4169b), mills and bridges. Handed out: Parchment's list (track parchment), its and Board's weather (sky), bridges of every folk (art-b).
- 01:39 Board and Flat reviewed. Board's list to track place (starts on Near: tell the owner), Flat's to track search. Hour and weather on Flat: not built, the owner's (advice: leave out).
- 01:50 Merged: signs (27f30751). A measuring tool (`tools/measure.sh`), as tracks had disturbed and removed each other's marks. Parchment's snow and fog approved, rain to be redrawn. The still Landscape is to cost less, on battery most (track C).
- 01:52 Merged: houses, roofs, rooms (b3cc4857). The art director's 23 proposals handed out: rest, wind, trees that live (track C); each land its ground, marshes, fields (land); falls, White Ship, mounds, lamps (art-b); woods (a new track, `woods`); insides (art-a).
- 02:00 Watch: nine building, power on, /tmp 3.5 GB free, load low. Merged: Parchment's weather (ad0ab9df), the map at rest on other layers. All as planned.
- 02:07 Measurings had starved the picture runs since 01:52: `measure.sh` shares the time now. Flat's first round seen and good (mazes, names from afar, below ground).
- 02:32 Built a0b90c83, four maps looked at in the app, six scenes alike, installed as the test build. Merged since: greyed land with its rim (0.1 to 0.3 ms), Board's list and weather, Flat's first round.
- 02:33 Watch: all nine at work, five wait their turn to measure (the pause between two is shorter now).
- 02:40 Flat's three rounds merged (2188e9eb), 2.6 to 3.4 ms a picture. The wind on film seen and good. Second reviews begin: Flat and Board; the app itself as a player uses it.
- 02:43 Insides show what a room is, only one's own cave opens (05e230dd; cost not measured yet). Bridges by folk, the White Ship, falls and rapids seen: falls in mid river sent back. Lands' own ground seen: Dol Guldur and Isengard too near the grey, sent back.
- 02:52 Seen and approved: all 45 lands' own ground (land/58, for the owner), Parchment's list with each land its own hand (d7ee9b9f), Board's rounds 1 and 2 (f5ae969c), night snow, morning and evening. Woods: far tones sent back. The queue for measuring now goes by who has waited longest; Board, Parchment, woods and insides are not measured yet.
- 03:01 Watch: all at work, load low (the measuring queue holds the card), 9 wait. Two more fresh reviewers begin: Landscape under and above ground, and Parchment after its mending.
- 03:13 Woods merged (220f5908) and approved, no dearer; marshes approved (land/59). Woods in full screen cost 18 to 28 ms a picture at full dots before and after: the woods' track now owns the Landscape's speed (branch native/lab-speed). Flat and Board have a fresh reviewer's list; Flat's hiding of door names and ways sent back.
- 03:20 Reviewer below ground done (work/deep-review/list.md): no holes or flicker, but dry lakes, chasms and lava as safe floors, glow without fire, rugs in tunnels. Shared between art-a (dress, light, peoples) and art-b (water, chasms, lava, closed caves). For the owner: which rooms in the rock are paved halls (by name?), from a picture. Board's third list seen (18-23), snow to be a dusting.
- 03:21 Falls, bridges, ship, gardens merged (68e55d5a), Nimrodel's cost open. Parchment's fresh reviewer done: good as a drawing, the signs are left (stairs down like a pistol, signs on houses when turned); handed to the parchment track. For the owner: Parchment's caves as hatched hollows from 12 px (picture).
- 03:30 The app's own reviewer done (work/app-review/list.md): search unseen in a small window sends its words to the game; home button stays after a route; handed to the search track. Map at rest measured (card's share, before -> now, 3456 x 2160): Bree 60 px 46 -> 28 %, 30 px 42 -> 38, 15 px 44 -> 34, night 35 -> 25, Mirkwood 48 -> 47; battery's pace 20 to 31 %. Fields approved (land/60). For the owner: hover text sooner than 3 s? search naming rooms not seen yet? a quiet ground while Landscape loads?
- 03:30 Watch: nobody stands still, nine wait to measure (some 30 minutes), 4.1 GB free on /tmp, on mains. Merged since three: insides, woods, water and bridges, marshes, fields, Parchment's three rounds, Board's third, lakes under the earth. Next safe build about four.
- 03:41 Hedges and near snow approved (land/61, 62), lakes under the earth right (art-b/djupet-1). For the owner: high mountains and great woods without rooms are grey too, and from afar that is much grey (land/62, third pair): grey only near rooms, or milder on mountains?
- 03:50 Below ground: drops, lava, closed caves (a650679f), dress, light and each land's rock (8c2ccaac); insides cost nothing (9.4/9.4, 13.0/12.9 ms). Parchment's third round (84cc50ab): 5.3 to 7.2 ms a picture while moving, 3.9 to 7.5 before; full screen in line. For the owner: parchment/36 (caves hatched? I advise black).
- 03:55 Built 95f5d7e9 and looked at in the app: all four maps right, but the Landscape took over 9 s to stand under load: given to the place track (native/lab-ready). Not installed: striped colour round the new drops (art-b mends it first).
- 04:00 Watch: nine at work, nobody still, eight wait to measure, 3.9 GB free on /tmp, on mains, load 11 to 21: numbers now have noise of tests and builds. So: at 07:30 all stop, and one clean series is run over everything, against a12cbb32, by the main session.
- 04:11 Weather round done (3a4c708c). Landscape near in full screen at full dots 15 to 17 ms dry, 17 to 22 in rain and snow; Board 10 / 14 / 12; Parchment 10 / 12 / 10. All 3D looks' land names fit the pane. A fresh reviewer begins on the weather and sky behind the text.
- 04:18 Built 9e74fe60: four maps right in the app at 16 s, six scenes ok, installed as the owner's test build. The stripes round the drops are gone (17394669), the drops are cliffs; cave hues held (6c2b1475, not in this build unless merged before it). Parchment's snow and fog mended.
- 04:30 Watch: seven at work, art-a and art-b wait only for the measuring queue (ten in it, one at a time), 3.8 GB free, on mains. Merged since: cave hues, drips that ask for no pictures, Flat's doors, look.mjs turn. The second round over the Landscape above ground begins, with a reviewer who has not seen it.
- 04:41 Flat and the app's faults done (5b81070a): search in a small window, letters kept after Esc, #map commands. Below ground costs nothing that shows. A reader of code goes through all the lab changed in the app itself and in src: keys, text, memory.
- 04:43 Third review of the Landscape, the first five: flaps in the grey land by water (land), names from afar (search), green knolls and clefts' ends (art-b), snow on steep roofs (art-a). Handed out.
- 04:48 Flaps by the water gone (2f93f2b7: 1160 cuts to 0). The moon's comb on the rivers: sky.
- 04:57 Code review: three ways a word reaches the wrong place (worst: with the map in its own window, a command typed in the main one goes to the search). All to the search track, before all else. Damaged cache file: place. Knolls and clefts mended (1bdb514a).
- 04:57 The sky behind the text reviewed: never hard to read; the moon (flat near text, dark in clouds), two lightnings, sunrise out of step with the map, a wedge by long lines, a jump every two hours. All to the sky track; two small matters of taste I decided (the moon keeps its face, dimmer; the hours follow the map's light).
- 04:57 Code review done: beside the keys and the cache file nothing worse; web client unchanged (6595 tests), nothing new written to the account, no graphics objects leaked over style changes.
- 05:00 Watch: eight tracks and the Landscape's reviewer at work, land is finished; queue down from ten to five; 3.6 GB free; on mains. Merged since 04:30: flaps by water, knolls, clefts, snow on roofs.
- 05:00 One track saw the battery 'Discharging': the charger is in (15 V 4.5 A, performance profile, 99 %), the status flips under load. Numbers stand.
- 05:01 Third review of the Landscape done: ten faults, five already mended or merging; the low falls (art-b), Ost-in-Edhil as an elvish ruin, ravines in snow (art-a), birds' size and small life in towns (land) handed out. Its good list: not to be touched.
- 05:21 Keys mended (277d53c0) and read again by the one who found the faults, with one unexplained failure to chase. The kept land mended (f42fb658): the Landscape stands after about 1 s at later starts (a hint, not alone on the machine).
- 05:31 Watch: ten at work. Load was 69 from a stress test of the keys: told to take a turn of measure.sh. /tmp back to 4.2 GB free (my old audit folder moved to disk). Merged since 05:00: keys, cache folder, elves' ruins and about 110 houses to their right folk, snow in chasms, grid lines at dusk, falls.
- 05:39 The unexplained failure of the keys found and made at will: a map slower than 1.5 s left the search open with the keys in it. Mend decided: it closes, says so, and the kept keys lie unsent in the input line. Parchment finished (9.9 to 11.2 ms full screen, slowest 15.7). Ships, ferries and hives drawn as such. Small life in Bree and Hobbiton on film (land/64-67).
- 05:40 Ships, ferries, hives, keeps merged (5fec05a3, 545 tests). art-a has no more to do.
- 05:43 Built 15eee0e3: all four maps right in the app after 9 s with load 15 (before: the Landscape was not). art-b, place, art-a, parchment finished. The last round begins an hour early: one reviewer on Board, Parchment, Flat, one who plays with the Landscape; lists by 06:45.
- 05:59 Last round, first five for the three: Parchment's missing trails (2536 rooms), names over signs on the Board, notes in the wrong room, door names from afar, great names twice. All out. The sky behind the text merged (d496ee26). The speed track: Mirkwood turning in full screen near 60, was 50.
- 06:00 Watch: nine at work, land waits for a number, load 4, 4.0 GB free, on mains. The speed track has written its notes (cde729ac).
- 06:05 Last round over the three done; a way into a death trap gets a red arrow of its own shape (place), Parchment's missing exits (parchment). The keys' late answer mended (7f02529d), under test by the reader. Picture for the harbour question ready.
- 06:18 Noon mended (the map went dark for 2.5 s once a MUME day): 30 days stepped, at most 5 degrees a second. Red arrows into death traps, names off signs, Board's snow, Parchment's trails and exits, birds and small life: all merged.
- 06:21 Last round, the Landscape in use: heavy rain's own lightning (already mended by sky), flets upstairs and the roof's black moment (art-a), the sun's steps (art-c). Sky and place finished.
- 06:25 **Usage limit reached: all agents stopped where they were.** Their work lies in their worktrees (uncommitted there or on their branches). Left: flets upstairs and the roof's black moment (art-a), moss in water (art-b), the sun's steps and the leaves (art-c), Parchment's cost after trails and exits, the names' last tests, the code reader's yes or no on the keys (7f02529d), the Landscape reviewer's list. Then: full tests and scenes on the tip, the clean measuring alone, the last build, installation only after the code reader's yes, pictures and questions to the owner. The owner's test build is still 9e74fe60.
- 06:30 Usage limit again, nothing resumed. Corrections: Parchment's trails and exits (native/lab-parchment2, 4 commits) are NOT merged, as 06:18 says; moss in water is merged (b6ac246e). The owner's test build 9e74fe60 lacks both key mends (277d53c0, 7f02529d). Unfinished and uncommitted: webcockpit-lab-art-a (flets), webcockpit-lab-art-c (the sun's steps).
- 07:00 Going on after half an hour's stop: keys' reader, parchment, art-a, art-c and the Landscape reviewer resumed. Speed finished and merged (e8044e48): Mirkwood 30 22.4 -> 15.4 ms, Lorien 18 26.3 -> 16.4; turning 53-60 pictures/s. All stop at 07:45, then the clean measuring alone.
- 07:14 **The keys: yes** (code reader, 7f02529d and d2eebf34, whose key code is the same). No key code is changed before the owner's build, or the yes falls. Kept for after it, all only when the map is silent over 1.5 s or the core over 2.5 s: 1. the first Enter after a late answer should only confirm, not send (a whole note went to the game); 2. texts from two windows are glued together (`keep_unsent`, `Kept::Window` sets `new_line`); 3. `#map` behind a kept line and its `;` does nothing; 4. the search still opens after a core that hung; read only: a held Enter at "not saved", openers through Lua or `%` aliases. `keys-kept.sh` should begin with `until HP:Fine`. Details in work/code-review/t.
- Parchment's trails and exits merged (e308908e, slowest frame 14.6 ms). The Landscape reviewer finished: list in work/last-land.
- 08:06 All tracks done. Built 57b8d5de: 569 tests, six scenes 0 difference, keys-kept 4 of 4, four maps, sunrise and heavy rain looked at in the app. **Installed as the owner's test build.** Clean series done (progress.md; work/clean). Four questions on the page. Reviewers' worktrees and the old tree removed (their diffs in work/removed). Left: the morning's summary with pictures about 09:00.
- 09:23 The night is finished: pictures and summary to the owner.
