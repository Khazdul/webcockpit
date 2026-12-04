# Round 2 and 3: what was done with the second method review

Review: `r2-method.md` (round 2 and its "Round 3" section).

| Finding | Decision |
|---|---|
| The first commit after the DOM mark is not the text's in the browsers | Accepted. Every browser number in the report is replaced by the damage rule; exact rows (quiet page, one commit per reply) are plotted, default-page rows are ranges. |
| Firefox with `layout.frame_rate` 0 is not level with tt++ | Accepted. The headline changes: 4–7 ms behind, 2.5 over the whole trip. |
| "An idle page paints at once" | Dropped from the report and the ideas file. |
| Every reply carried Room.Info | Round 3 run the same evening: Char.Vitals only (`WC_GMCP=vitals`). The map turned out not to matter. |
| `MozAfterPaint` empty | Tried `window.addEventListener`; still empty. Left; damage is the only witness. |
| First line after silence: split tt++ from kitty | Not done (needs `nc` in kitty and tt++ under strace). The report states the observation for kitty + tt++ and Mudlet only; browser figures dropped until redone with the text's commit. |
| Cost wording | Accepted as edited ("in the paired runs", "one pair"). |
| Flush in the message task is the first thing to try | Tried at once as a trial (r4): no change. Recorded in README §7 and idea 9. |
| Panes-off run on today's build; DOM mark from `.wc-output` | Not done tonight (time). First steps of the follow-up. |

## The page: last round

Reader review `r2-reader.md` (12 changes, 6 "must") and the method
reviewer's "Round 4: the page" (18 items, 6 "must"): all accepted and sent
to the build agent in one round. Where they overlapped, the method
reviewer decided what may be claimed and the reader reviewer how it is
said. Both verdicts: showable after these fixes. Skipped from the reader's
round 1 list and still open: the small multiples ("every test side by
side") and an "Inside Firefox" details section.
