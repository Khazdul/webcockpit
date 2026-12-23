# 0212 — A saved session is saved whole

- Status: Accepted (2026-12-23), a fix outside the stages (known to the owner
  from play; the owner asked for it after the desktop app had it).
- Context: a session is a chain of runs, and it counts as saved when any of
  its runs is (`src/runs/stitch.ts`). Only Exit and History's rating saved
  the chain (`saveChain`, `save`). A run played on a saved session that
  ended in another way (rent, a lost connection, a closed tab) was itself
  not saved: History said "Saved" for the whole, the run never went to the
  account, and the sweep deleted it after 14 days.
- Extends: ADR 0018 "LiveRuns", "RunLibrary" (the sweep), ADR 0153 (the
  queue takes sealed, saved runs).

## Decision

1. **At a run's end** (`run_end`, however it came) `LiveRuns.saveRest` saves
   the runs of its chain that are not saved, when the chain is.
2. **At the sweep**, before anything is deleted, the same is done for every
   session: it takes what a closed tab or a crash left, and the runs missed
   before this fix that are still within their 14 days. A run still recorded
   here or in another tab is left to its own end.
3. **The added runs have no rating of their own** (0); the session's is the
   highest of its runs, so it stands. Runs that are saved are not touched.
4. **Nothing else is saved.** A session never saved stays unsaved. One that
   was deleted has no saved run left, so what is played after it is not saved.
5. **Sharing does not save a run**, as before: a shared link is a copy of its
   own, made at the time, and does not grow.

The desktop app calls the same `RunLibrary.saveRest`.
