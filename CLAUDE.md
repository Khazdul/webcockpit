# WebCockpit — Notes for Claude

A MUD client for MUME that runs entirely in the user's browser. Loaded from
a link. The game connection goes straight to MUME; a small Cloudflare
backend beside it (spec §7, being built from stage 58) keeps optional
accounts in sync, counts use and hosts shared runs. Target: hundreds of
users, tt++-level feature parity, minimal latency, TUI look and feel.

## Project phase

**Current phase: Build.** `intent.md` and `spec.md` approved 2026-09-27.
See `progress.md` for the current stage and the last session's handoff.

1. `intent.md` — what and why. Written through a grilling session with the
   owner. Nothing else starts until it is approved.
2. `spec.md` — how. Derived from `intent.md`. Approved by the owner.
3. Build in stages (etapper). Each stage ends with something the owner can
   test in the browser and give direction on.

## Authoritative documents

- `intent.md` — goals, non-goals, users, success criteria. Wins over
  everything else.
- `spec.md` — architecture, requirements and stage plan.
- `docs/decisions/` — Architecture Decision Records, append-only,
  numbered `NNNN-title.md`.
- `progress.md` — stage status table and session log. Start here.
- `docs/stages/NN-name.md` — one file per stage: plan, task checklist,
  test guide, owner feedback.
- `notes/grilling.md` — raw Q&A log from the intent sessions. Source
  material, not authoritative.
- `notes/research/` — research notes. `cockpit-inventory.md` is the
  normative appendix to `spec.md` ("Inv §n").

## The two clients

The web client (this file, `intent.md`, `spec.md`) and the desktop app in `native/`
(its own `CLAUDE.md`, intent, spec and progress) are two products that live side by
side (the owner, 2026-12-26). The app uses this client's code in `src/` and has a life
of its own beside it: maps in 3D, a sky of its own and more. Each is released by
itself: the web by a tag `v…`, the app by `native-v…`. The web client never imports
from `native/` and never waits for it.

**What must always work in both**, whichever was released last:

- Login: one account, the same words and rules; a session of the one never harms the other.
- Sync: profiles, scripts, characters, looks and saved runs made in one are there in the other. Panes
  and settings are separate items for each, on purpose (`native/intent.md`, goal 4).
- Scripts, Lua, rules, timers and commands behave the same: they are the same code in `src/`.
- Older releases of the app are out there and are not all updated. What the account
  service or a synced item gets new must leave them working: a new field is kept by who
  does not know it, never a new version of a settings item without a plan for them.
- A change to `worker/`, `shared/cloud/`, `src/cloud/` or a synced shape is tried with the
  other client too, and names in its stage file what an old one does with it.

**Who builds where.** Start `claude` in the root for the web client and the account
service, in `native/` for the app. Both may go on at the same time, each session in a
worktree of its own; `src/` and `shared/` are common ground: change them in small commits
of their own, to `main` soon. What one gets that the other may want is one line in a
list: "From the web, not in the app yet" in `native/progress.md`, "From the app, not in
the web yet" in `progress.md`.

What a session on the web client owes it:

- Shared code (`src/`, `public/`) goes into the app at its next build. Views do
  not: the app draws its own panes, pages and menus (`native/core/ui/`).
- When a change gives the player something new or different that the app must
  build or adapt itself, add a line to "From the web, not in the app yet" in
  `native/progress.md`, in the same commit or the next. Do not build it there
  unless the owner asks.
- A push of `main` that touches `src/` builds and checks the app on Linux,
  Windows and macOS (`.github/workflows/native.yml`). Look at the result
  (`gh run list --workflow native.yml`). Red does not hold up a web release:
  tell the owner, and note it in the same list.

## Reference project (read-only)

`/home/ole/MUME` is Cockpit, the owner's terminal client (TinTin++ + Lua +
tmux). Use it as a **knowledge reference**: how MUME's GMCP works
(`docs/gmcp.md`), how panes look and behave (`docs/*-pane.md`), lessons
learned (`docs/decisions/`), and real session logs as test material.

- Never copy or port code from it. WebCockpit is a new codebase.
- Never modify anything under `/home/ole/MUME`.
- The visual target is "very close to Cockpit", not pixel-identical.

## Working mode

- The owner wants minimal involvement: ask only for decisions that are
  genuinely theirs (direction, scope, UX taste, trade-offs with user
  impact). Decide technical details yourself and record them as ADRs.
- Subagents do the building. The main session plans, delegates, verifies.
- Every stage ends with a short test guide for the owner: what to open,
  what to try, what feedback is wanted.

## Tests and worktrees (lessons of 2026-11-13)

- Full e2e at 5 workers, alone on the machine: building agents that
  run their own e2e at the same time make it fail under load. Rerun a
  failing file alone before calling it a regression.
- No source edits under a running dev server while an e2e run uses it
  (the pages reload and tests fail in a clump).
- A worktree agent gets its own dev server port (`WC_E2E_PORT`), never
  5173 (the owner's test server), and links `node_modules` from the
  main checkout. It must never `git add` that link: a committed link
  once replaced the real directory at the merge.
- A worktree may start at an old commit: branch from `main` by name.
- `/tmp` is a tmpfs. If Chromium starts crashing in tests ("Page
  crashed", "Target crashed"), look at `df -h /tmp` first
  (`tests/setup/clean-tmp.ts`).

## Measuring smoothness (lessons of 2026-11-26, stage 79)

- Frame rates from a real window depend on the laptop's power: on
  battery Firefox loses frames that it keeps on mains. Note
  `cat /sys/class/power_supply/BAT*/status` with every headed number, and
  never compare a run on battery with one on mains.
- A locked screen halves every headed frame rate; check `LockedHint`.
- A page's rAF counts the main thread's frames, not the compositor's.
  Headless Firefox is software WebRender and its screenshots are at CSS
  scale whatever the device scale.
- The tools are in `notes/research/balloons/pacing/`.
- The owner's dev server on 5173 keeps the version it was started with:
  `about.spec` and `cloud-stats.spec` fail against it after a release
  until it is restarted. A full e2e run rewrites screenshots under
  `docs/stages/img/`: restore them (`git checkout -- docs/stages/img`).

## Language

- Conversation with the owner: Swedish.
- Code, comments, commit messages, docs: English.
- Conventional commits: `feat:`, `fix:`, `docs:`, `refactor:`, `chore:`.

## Sessions and traceability

Work happens in separate sessions, normally one stage (or one part of a
stage) per session. The repository is the only memory between sessions.

At session start:

1. Read `CLAUDE.md`, `progress.md`, and the current stage file.
2. Read `spec.md` sections and ADRs the stage touches. Read the inventory
   only for the sections you need (it is long).

During the session:

- Keep the stage file's task checklist current.
- Record technical decisions as ADRs.
- Commit in small conventional commits.

At session end (always, even if interrupted work remains):

- Append an entry to the session log in `progress.md`: date, stage, what
  was done, what is next, open issues, and commits.
- Keep it to about 5–10 lines. The details live in git, the stage file
  and the ADRs.
- Update the stage status table.
- Commit.

A new stage starts by writing `docs/stages/NN-name.md` from spec §5. The
file holds the plan, the tasks and the test guide. The owner's feedback
after testing goes in the same file.
