# Track text: hidden exits and warnings after the exits line

**What.** When a room comes, its exits line is followed by what the map knows and MUME does not say, in MMapper's form:
`Exits: west, down. - N:gnarledroots(damage) D:(damage,fall).` Hidden doors by name (`(hidden)` when the map has no name);
the words are MMapper's own: noflee, random, special, damage, fall, guarded, loop, oneway, hasnoflee, attention, deathtrap,
smob, rattlesnake, underwater. Door names are yellow; deathtrap, fall and damage red; what may cost (noflee, attention,
smob …) amber; the rest grey. Two switches: Settings, Mapper: Hidden exits in text, Exit warnings.

A click on a door's name puts `open gnarledroots north` in the input line. It is never sent by itself.

**Try it** (`tools/lab-mume.ts`):

1. `goto #18908`: a hidden door, damage and a fall.
2. `goto #25560`: five hidden doors. Click a name.
3. `goto #669`: death traps. `goto #3461`: hidden doors without names.
4. Turn a switch off, `look`.
5. `#panes map off`, then walk: the exits are still told.

**How.** `core/exits-line.ts` (pure, from MMapper's `getExitKeywords` and `enhanceExits`). The map's thread works the words out for
each Room.Info it locates, and the answer goes with `roomNotes`. The line and the answer find each other by their Room.Info,
so several moves at once each get their own. `append` puts the words at the end of the line already in the window; no bus event, so
no rule, capture or recorded run sees them. A played run gets them from the viewer's own map and switches; a spotlight does not.

- With Hidden exits off, a hidden door is not given away by its warnings, unless MUME names that exit.
- With the map pane off, the map's thread starts at the first room all the same and only tracks: it draws nothing. Both
  switches off: it is not started. Room notes still need the pane, as before.

**Cost, measured.** From the exits line to the words: 0.1 to 0.5 ms over 77 rooms, map shown and hidden: the same picture as a rule.
The text waits for nothing. 1.2 µs a room for the words. Map hidden: about 8 MB more memory with the switches on
than off (448 against 440 MB, one run each, so within what a run may vary). 30 rooms walked, a step each 2 ms, eleven times (map shown and hidden, warm and
cold): each line had its own room's.

**Seen once.** In a twelfth walk, a first start on a loaded machine, 17 lines got no words (none got wrong ones); it did
not come back, also not with 40 busy programs. The likely cause: the map had not loaded yet. Since then the last eight rooms passed
while it loads get theirs when it is there; earlier ones do not.

**Not done.** A long line may wrap to one more row; the row is there before the next picture as a rule, but the two are not
tied together. The words are not in the web client. Not tried against the real MUME (its lines and Room.Info are the stand-in's).
In a log text copied from the window the words come along, as in MMapper.

**Next.** Whole words instead of MMapper's (`north: gnarledroots (damage)`), if the owner prefers it: a picture was made, a few lines to
change. Room notes with the map off: one line. What a door needs (key, no pick) could go in the same place.
