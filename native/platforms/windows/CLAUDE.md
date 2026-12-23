# Windows: notes for Claude

The app's part for Windows. `../../CLAUDE.md` holds here too; where it is said how
to work beside the owner, always. Read this, `progress.md` and
`../../notes/platforms.md`, then what the task needs. You work on the owner's Linux
machine: Windows is at GitHub and in a virtual machine.

- `src/`: the app's list (`../../app/src/system.rs`, which says what each is for)
  for Windows. `../linux/src` is a filled-in one to compare with. This folder is
  yours to change. A change in `app/` or `core/` is a commit of its own, goes to
  `main` first, and leaves the scenes and checks on Linux as they were
  (`../linux/CLAUDE.md`). A new row in the list is added to all three systems in
  the same commit.
- `package/`: the installer. `tools/`: checks only for Windows.

## Checks

- Here, in seconds, does the part compile: `cargo check --target
  x86_64-pc-windows-msvc --target-dir ~/.cache/webcockpit-native-target/stubs-windows`
  in this folder (the target is installed). The app itself is built at GitHub.
- GitHub: `.github/workflows/native.yml`, job `windows`, at each push of
  `native/**`; `gh run view --log-failed`. When the app draws, set `scenes: true` for it:
  `tools/scenes.mjs` compares with `../../reference`, and its pictures are kept as an artifact.
  GitHub's screen is small (1024x768, `Set-DisplayResolution`), its graphics are software.
- Reference pictures are made on Linux only. What the paint thread makes should be
  equal; a limit for the rest is set from what is measured, in the scene (`# limit`).
