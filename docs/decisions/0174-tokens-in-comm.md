# 0174 — Tokens in the Comm pane

Date: 2026-11-28. Status: accepted (stage 81 part C). Related: ADR 0134
(the Comm pane and its performance rules), ADR 0169 (looks, the
resolver), ADR 0171 (map tokens, the fan), ADR 0173 (the directory),
ADR 0122 (the Group pane), `docs/stages/81-presets-and-comm-tokens.md`.

## Context

The owner (2026-11-28): the Comm pane's column should show tokens where
we know a player's portrait; the Group entry the group leader largest,
smaller members below and `+n`, as the map draws several in a room; and
the thread a token by every message, Public, Group and private chats, and
by the Group notes, wherever the look is known. Stage 80 drew looks in the
Character pane, on the map and in Group; Comm had initials and icons.

## Decision

### What counts as known

- One rule, on the resolver's answer only (`knownLook`,
  `src/panes/token-model.ts`): a look is known unless it is the neutral
  silhouette (`from: 'unknown'`) or the type icon (`from: 'icon'`). So:
  yourself once your race is known (or your choice), an assignment for the
  name, a directory row (its token or its kinds' drawing), an NPC's
  library match. No rule of Comm's own: Comm asks `resolveSelf` and
  `resolveMember` (`src/looks/resolve.ts`) as Group and the map do.
- `CommLooks` (`src/panes/comm-looks.ts`, pure) asks per *slot*: `self`
  (your messages), `p:<name>` (a player), `n:<name>` (an NPC talker,
  `talker-type: npc`); a name that is your character's resolves as
  yourself. Answers are memoized per slot and dropped together
  (`reset`) when anything they depend on changes: the looks store (a
  choice, the picker's preview, the directory's answers, an own image),
  the library's load, your name, race, subrace or sex (a key of those,
  so a `char` change that is only vitals does nothing).
- **The directory covers only names it was asked for**: the group's
  players (ADR 0173), cached 24 hours in `localStorage`. `dirFor` works
  for any name, so a person you were grouped with in the last day shows
  in Comm too; a person you only talk with does not. Asking the directory
  for chat partners would be cheap (the route takes any 40 names, no
  backend change) but tells the service who talks with whom, which the
  privacy page does not say. Left for the owner (open point below).
- Where no looks are drawn (`ctx.looks` absent, or the log player:
  ADR 0169 `mode: 'none'`) `CommLooks.on` is false and the pane builds no
  slot and no token: its DOM is what it was before.

### The column

- **A private chat**: the disc shows the person's token when known, its
  ring the person's Comm colour muted 25 % toward grey 140 (the R3 rule
  in CSS, `color-mix`); else the initial, as before. List, rail, the
  phone's rail and the folded chip alike. The search's People rows keep
  the initial.
- **Group**: while you are in a group, a cluster in the disc: you and the
  group's players (no NPCs: Comm's Group is the players' talk), the leader
  whole and the others as the map's fan (`clusterLayout`: the whole one
  0.7 of the box at 37 % from the top, the others 0.38 along the lower
  edge at 78 %, a step of at most 1.05 d, three, then a `+n` disc; back to
  front `+n`, the small ones last to first, the whole one on top). The
  rings are the members' map hues (`GameState.groupTable`, yours
  `SELF_COLOR`), as in Group and on the map. Unknown looks in it are drawn
  as the map draws them (the silhouette): the cluster stands for the
  group and its count. The cluster is drawn only when at least one look
  in it is known; otherwise, and outside a group, the people icon as
  before. Public keeps its icon. The cluster's box reaches 0.25 em past
  the 1.9 em disc into the entry's padding and gap, so the small ones are
  about 10 px at the default size.
- **The leader**: GMCP has no leader (`notes/research/gmcp-group.md`).
  `GroupLeader` (`src/gmcp/group-leader.ts`, in `GameState.leader`) reads
  MUME's text as seen in the owner's run logs: `You are now a member of
  X's group.`, `X transfers group leadership to you.`, `You transfer group
  leadership to X.`, `X is now a group member.` (you added someone: only
  the leader can; used only while no leader is known) and the first row
  of the `group` table (MUME lists the leader first, seen before and after
  a transfer). It is forgotten when the group has no members and with the
  character. Unknown, or not in the group: yourself first (the map's rule
  for a room). One `includes('roup')` rejects other lines.

### The thread

- A token (`span.wc-cm-tk`, `data-tk` = the slot, itself the disc) before the sender's
  name: the first name of a Public or Group line (not the destination),
  the start of a bubble (a bubble shows no name; yours and theirs), the
  name of a "joined" / "left" note. 1.1 em, so one text row in every
  line's own size (the notes and the chat's action lines are smaller),
  its ring the sender's Comm colour.
- **Unknown: nothing.** A sender whose look is not known gets no token
  and takes no room: the lines start with the name as before, and in the
  TUI's flowing text a missing glyph reads better than an empty gutter on
  most lines (most talkers are strangers). Its name (a bubble: its text)
  carries the slot as an attribute (`data-tka`), so a look that becomes
  known later puts the token in place; one that goes back to unknown is
  `hidden`.
- Your own messages: your look; the enemy's `*Name*` and a message with
  no talker: no slot.

### Shared drawing

- `src/panes/token.ts` and `token.css`: the disc `.wc-tkd` (backing per
  kind, the R3 ring from `--c`), the baked engravings (once per page per
  portrait, sex and pixel bucket, at the largest token's size), two
  painters over them, `faceDisc` and `clusterEl`. `token-model.ts` holds
  the pure parts (`lookKey`, `knownLook`, `clusterLayout`, `clusterPick`).
  Moved out of `src/panes/group.ts`; Group keeps its button, its ring
  size and the HP arc, and its disc keeps the class `wc-gp-tkd` (its
  selectors and the e2e).
- **Two painters, one disc.** `paintToken` puts an `<img>` in the disc
  (Group: a few rows; unchanged, so Group looks and behaves as before).
  `TokenSheet` (Comm) gives the disc a class whose rule, in one
  `<style>` per document, is the picture as a background: a hundred
  messages of one look share one rule and one image, and a disc is one
  element. Measured in headless Firefox: 200 lines with an `<img>` each
  cost about 5.6 ms to build and lay out against 2.3 without, 200 with a
  classed background 2.5; Chromium 3.4 / 2.2 / 1.9. The crop is the
  same: the `<img>`'s `scale(s)` about its origin is
  `background-size: s` at `background-position` = that origin. A library
  picture is probed once with an `Image` (a failure falls to `alt`); a
  drawing is baked after a `setTimeout`, never inside a render, its
  discs showing the bare backing until the sheet says it is ready.

### Updates and cost (ADR 0134 rules)

- A message renders once: its slot (itself the disc) is painted when it
  is built, from the memo (a `Map` lookup) and the sheet (a class). No
  layout is read.
- A look changing marks the pane; its next render (one per frame) drops
  the memo and walks the thread's marked senders
  (`querySelectorAll('[data-tka]')`, at most the shown messages),
  painting only what changed and putting in a token where one became
  known. The thread is not rebuilt (the e2e holds a mark on every row
  across an assignment and a directory answer). The picker's preview,
  which changes on every pick, costs one such walk a frame.
- The column's rows carry the token's key in their signature and repaint
  their disc only when it changed. The Group cluster follows a key of the
  players, their hues and the leader, computed on `group` changes, so a
  vitals update does nothing.
- A picture is fetched or baked once per look and is one CSS rule: the
  library's URL, the baked drawing's URL, an own image's `data:` URL.
  When a drawing is baked or a picture fails, the sheet tells the pane,
  which paints again as for a look change.

## Measurements

`node bench/pane-cost.ts --url main=…,branch=… --only comm --looks
--runs 3` (the bench gained `--looks`, `--only comm` and a seed row: the
1000-message history in one delivery), production builds of `4de318c1`
(main) and this branch, interleaved, Firefox and Chromium on the GPU at
the owner's geometry; results in `bench/results/comm-tokens-81.md`.

Final run (2026-11-28 15:58, load 0.9–3, **on battery** (`Discharging`
before and after; both builds in the same interleaved run, so they
compare with each other, not with runs on mains), screen not locked).
Medians are ranges over 4 runs, ms:

| | Firefox main | Firefox branch | Chromium main | Chromium branch |
|---|---|---|---|---|
| seed (1000 in one delivery): longest frame | 12.1–16.0 | 19.5–25.1 | 10.0–11.8 | 18.6–21.6 |
| seed: pane script | 19.8–25.9 | 25.9–33.3 | 44.6–53.0 | 64.9–69.9 |
| message task, median | 0.72–0.74 | 0.70–0.78 | 0.38–0.41 | 0.39–0.42 |
| frame after a message, median / p95 | 6.1–7.1 / 8.7–9.6 | 7.4–8.0 / 10.8–12.1 | 4.2–4.6 / 6.5–7.6 | 5.3–5.7 / 7.5–9.5 |
| pane render script, median | 3.2–3.6 | 4.6–4.8 | 1.6–1.7 | 1.6–1.9 |
| burst (50 in 1 s): frames median / p95 / max | 3.6–4.0 / 5.0–6.4 / 5.6–8.9 | 4.5–4.9 / 5.6–6.8 / 6.3–10.2 | 3.3–3.9 / 6.3–8.9 / 7.7–9.7 | 3.1–3.9 / 7.2–8.5 / 8.2–10.2 |
| burst: long frames | 1–2 | 1–2 | 0–1 | 0 |
| burst: main thread per message (trace) | — | — | 5.9–6.4 | 6.2–6.7 |

**A cost beyond noise, reported for the owner (ADR 0134 rule):** with
eight of twelve talkers and yourself known (the worst ordinary case),
a message's frame costs about 1.3 ms more in Firefox and 1.1 ms more in
Chromium (median), the pane's own script 1.3 ms more in Firefox (none
measurable in Chromium), and the 1000-message seed 6–10 ms more. The
burst stays without new long frames. Where the cost is (measured in the
dev build, headless Firefox, the same 1000 + 40 messages, looks on
against off): the forced layout the thread's list does after each
append (`toBottom` reading `scrollHeight`) is about 0.7 ms longer with
the tokens in the thread, and removing the tokens from the DOM takes
most of it back; neither `display: none` on them nor dropping their
inline style, their attributes, the sibling and structural selectors
or `contain` on them changed it. So it scales with the number of token
elements that stay in the thread while the list is laid out again; why
Firefox's flush touches them on every append was not found. Already
taken out on the way: an `<img>` per token (now a shared background per
picture), a hidden slot per unknown sender (now only an attribute), a
drawing baked inside a render (now after a timeout). An earlier run at
load 7–15 (two other agents testing) showed the same direction with
wide ranges (`bench/results/comm-tokens-81.md` holds the final run).

## Open points

- **Chat partners in the directory**: asking the directory for the names
  you talk with (not only the group's) would show shared looks in private
  chats and Public for people you never grouped with. Cheap and without
  a backend change, but the privacy page would have to say the service
  sees whom a client talks with. The owner's call.
- The leader from text: a client that joins a session after the group
  was formed knows the leader only after a `group` command, a join or a
  transfer (until then: you first). A hidden `group` with the info poll
  would tell; not done (it was left to the owner in stage 80 too).
- The search's People rows keep the initial.

## Consequences

- Group's disc is the shared one; a change to the disc's look changes
  both panes.
- A new pane that draws looks uses `token.ts` and asks the resolver; it
  adds no rule.
