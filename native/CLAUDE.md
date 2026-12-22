# Native client: notes for Claude

A native desktop client for MUME beside the web client in this repository.
Read `intent.md` and `spec.md` (drafts until the owner approves them),
`progress.md` (where it stands) and `notes/brainstorm.md` (how it was decided). The web client's `intent.md` and `spec.md` do not apply here, but
its rules on language, commits and the owner's time do (`../CLAUDE.md`).

- The web client never imports from `native/`. A change in `../src` made for
  this client is a commit of its own and passes the web client's tests.
- `app/`: the Rust window. `core/`: the TypeScript entry that puts the
  shared core (`../src`) together without a browser. `tools/`: checks.
- Rust is in `~/.cargo/bin` (rustup; not on the shell's PATH).
- `tools/smoke.sh out.png` runs the app on hidden workspace 8 against a fake
  server and gives a picture; it never disturbs the owner's workspace.
- Latency is measured with `../notes/research/latency/commit-bench.mjs
  native`, with powwow in the same series, on mains, performance profile and
  a machine nobody touches: tell the owner first.
- What may be written to the owner's account is `REAL` in `app/src/cloud.rs`:
  a new kind only on the owner's word, tried on a local service first.
- Work is on the branch `native`. Nothing is pushed without the owner's word.
