# Native client: notes for Claude

A native desktop client for MUME beside the web client in this repository, with a life
of its own since 0.2.0: maps in 3D, its own sky, search and more (`notes/lab.md` says what the
owner chose and why; read the part you touch). What must always work in both clients is in
`../CLAUDE.md`, "The two clients".
Read `intent.md` and `spec.md` (approved 2026-12-23),
`progress.md` (where it stands) and `notes/brainstorm.md` (how it was decided). The web client's `intent.md` and `spec.md` do not apply here, but
its rules on language, commits and the owner's time do (`../CLAUDE.md`).

- The web client never imports from `native/`. A change in `../src` made for
  this client is a commit of its own and passes the web client's tests.
- `app/`: the Rust window. `core/`: the TypeScript entry that puts the
  shared core (`../src`) together without a browser. `tools/`: checks for every
  system.
- `platforms/<system>/`: all that knows its system, with a CLAUDE.md and a
  progress.md of its own. `app/` reaches it through `app/src/system.rs` only.
- `reference/`: the scenes and how they look on Linux. After any change to the app:
  `node tools/scenes.mjs --app <build> --via platforms/linux/tools/hidden.sh --jobs 6`
  (10 s). `--update` only when the look was meant to change.
- Rust is in `~/.cargo/bin` (rustup; not on the shell's PATH).
- `platforms/linux/tools/smoke.sh out.png` runs the app on hidden workspace 8 against a fake
  server and gives a picture; it never disturbs the owner's workspace.
- Latency is measured with `../notes/research/latency/commit-bench.mjs
  native`, with powwow in the same series, on mains, performance profile and
  a machine nobody touches: tell the owner first.
- What may be written to the owner's account is `REAL` in `app/src/cloud.rs`:
  a new kind only on the owner's word, tried on a local service first.
- Work is on `main`, in `native/` (merged 2026-12-22). Work branches named
  `native/<system>` (and `native/ground` for step 1 of `notes/platforms.md`) may
  be pushed without asking (the owner, 2026-12-23). `main`, tags and releases are
  not pushed
  without the owner's word, each time: a push of `main` for a web release takes the
  app's commits along, which is fine, and `native-v…` tags are the app's.

## Sessions

Start `claude` in `native/` for the app itself, in `native/platforms/<system>/`
for a system. `../CLAUDE.md` is read too; where the two
differ this file holds. Its reading list is the web client's: here it is this
file, `progress.md`, then what the task needs of `intent.md` and `spec.md`.
What the web client has got since and the app has not is listed in `progress.md`
("From the web, not in the app yet"): tell the owner when something waits there. What the app gets
that a web player may expect too goes in the other list, "From the app, not in the web yet" in `../progress.md`.
At the end: the log and "Start here" in `native/progress.md`, not the root's,
and a commit.

The app is in daily use by the owner. What disturbs them comes first, and
their tests never hold up the work.

## Several sessions at once

- A worktree each: `git worktree add ../webcockpit-<system> -b native/<system> main`
  in the root, then `ln -s <root>/node_modules node_modules` in it (never `git add`
  the link). The main checkout is the owner's.
- A target folder each, `~/.cache/webcockpit-native-<system>`: two builds in one
  would put their programs over each other.
- To `main`: first take `main` into the branch and check, then in the main checkout, when it is
  clean, `git merge --ff-only native/<system>`. Often, in small pieces; what
  changes `app/` or `core/` first and alone. Pushing `main` is the owner's word.
- Checks on workspace 8 may meet another session's; `pace.sh` needs the machine alone.

## Working safely beside the owner

- Conversation in Swedish, and the owner's pronouns are they/them.
- Build and test in a target folder of its own: `cargo build --release
  --target-dir ~/.cache/webcockpit-native-target`, then
  `APP=~/.cache/webcockpit-native-target/release/mumecockpit platforms/linux/tools/play.sh …`.
  The owner runs the released AppImage, `~/.local/opt/mumecockpit/` (since 2026-12-23): never
  touch it, it updates itself. They may still start `app/target/release/mumecockpit` to try `main`: build
  there only when `pgrep -a mumecockpit` finds nothing (a file
  replaced under a running app breaks its restart at `#login`).
- `~/.config/mumecockpit` is the owner's: read only. Checks use `--dir`.
- The local account service: `WC_API_PORT=8797
  WC_DEV_FLAGS=accounts,sync,runs WC_DEV_PERSIST=<folder> npm run dev:cloud --
  --port 5497 --strictPort` in the root, `tools/cloud-account.sh
  http://127.0.0.1:8797 make`, then `play.sh … --cloud
  http://127.0.0.1:8797 --cloud-write <kinds>`. Ports 5173 and 8787 are the
  owner's. Clear the test's keyring entry after (`secret-tool clear
  application mumecockpit service <address> folder <dir>`).
- A `hyprctl` command that closes or focuses a window never runs with an
  empty address: it would take the owner's. Panes' own windows are checked
  with `platforms/linux/tools/own-windows.sh`, in a compositor of its own.

## The owner's taste

Calm first: what moves is barely noticed, soft and even; nothing that moves is taken back without asking them.
The icons hop with the game, the land glides. The sky never stops by itself on the battery. The text is always easy to
read and never waits. Choices of looks go to them as pictures or short films, with a recommendation.

## Checks for what is drawn and typed

- `tools/keys-kept.sh` (words for a field never reach the game), `platforms/linux/tools/own-windows.sh`, `tools/scenes.mjs`.
- The card's load only through `tools/measure.sh`, on mains; battery with `platforms/linux/tools/battery.py`, the owner told first.
- Shaders must also compile on Direct3D (Windows): `platforms/windows/`.
- `native.yml` green on all three systems before a tag `native-v…`.
