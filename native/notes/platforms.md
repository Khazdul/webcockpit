# Other systems: the plan

> APPROVED by the owner 2026-12-23: one repository, a folder and a Claude
> session for each system, Linux as the reference, build and release first and
> mend on players' reports.

## Folders

```
native/
  core/                 the shared TypeScript            (as now)
  app/                  the shared Rust: window, drawing (as now)
  platforms/
    linux/              CLAUDE.md  progress.md  src/  package/  tools/
    windows/            the same
    macos/              the same
  reference/            the scenes and their pictures, taken from Linux
  tools/                checks that run on every system
```

- Hyprland and every other Linux are one platform: one package for all.
- `platforms/<system>/src/` is the only code that knows its system. `app/`
  takes in the one it is built for and calls it through one list of functions:
  the player's folder and its rights, the keyring, choosing a file, the
  clipboard, opening a link, a font for a missing character, how the graphics
  start, the ways a program is ended, what the connection's timeouts are called,
  a start again, installing an update.
- That is some 40 lines in nine files today (`cloud.rs`, `ending.rs`,
  `folder.rs`, `gfx.rs`, `image.rs`, `log.rs`, `main.rs`, `net.rs`,
  `running.rs`). Everything else is shared.

## Sessions

- Start `claude` in `native/platforms/<system>/`: it reads the web's, the app's
  and its own CLAUDE.md, and its own progress.
- It changes its own folder freely. A change in `app/` or `core/` is a commit of
  its own that leaves the reference pictures and the checks on Linux as they were.
- Two sessions at once: a worktree each.

## A change's way

1. The web client, by the owner.
2. Linux: this app, tried by the owner. New reference pictures when the look changed.
3. A push builds and checks all systems at GitHub. Green: nothing to do for the
   others. Red: that system's session mends it.

One version number for all. A system that is red is left out of a release and keeps the last.

## Checks

- The same scenes (`--play`) on every system, compared with `reference/`. The
  shapes and sheets are the app's own painter, so they should be equal; what the
  graphics card draws may differ by a little at the edges. The limit is set from
  what is measured, not guessed. (2026-12-23, this laptop's card beside GitHub's software: nothing
  the eye sees, under 0.01 of 1000 pixels in each of six scenes; the limit is 0.2.)
- Speed, a real keyboard and several screens are not checked there: a player's.

| | Build | Try |
|---|---|---|
| Linux | GitHub, on an old system: a program built here needs glibc 2.43, which few have | virtual machines here (GNOME, KDE, X11) |
| Windows | GitHub | a virtual machine here |
| macOS | GitHub (Apple's own machines) | there by pictures; now and then on a Mac the owner can borrow |

## macOS and Metal

Metal is Apple's own way to the graphics card. OpenGL, which the app speaks,
Apple calls outdated; it still works, at version 4.1, and is not the kind (ES 3)
that the app, the web's map and the weather are written for.

ANGLE translates ES 3 into Metal. Chrome does so on a Mac. With it our drawing
code stays one, and the Mac still uses Metal. Writing our own Metal code would
mean the map and the weather a second time, apart from the web's. To be tried
first: whether ANGLE lets the window, the map and the weather share pictures
between threads, which the app's speed rests on. Own Metal code only for the part where
measurement shows it is needed.

## Updates

- The app asks for a small file on GitHub (the latest version, for each system
  where it is, its size and its signature) at the start and every few hours.
  No name, no account, nothing of the player's; one switch in Settings turns it off.
- News is a line on the start page and a mark in the bar, as on the web. Never
  in the way of a game, and nothing is fetched before the press.
- **Update** fetches the file (some 30 MB), checks our signature, puts it beside
  the old one and starts again. In a game it waits for the exit. Without a right
  signature nothing is changed.
- The version before is kept. A new one that does not reach its start page is
  taken back at the next start.
- Where a package manager installed it, that one updates; the app only tells.
- The key that signs: in GitHub's secrets, with a copy only the owner has. Lost,
  no installed app could be updated again.

(Built 2026-12-23: `../spec.md` 6b. What a system does is `update_put` and its three neighbours in `app/src/system.rs`.)

## Packages

| | File | What the player meets |
|---|---|---|
| Linux | an AppImage; for Arch a package (AUR) later | nothing |
| Windows | an installer for the player alone, no administrator | a warning until it is signed and known. SignPath signs open projects free, if it takes us |
| macOS | a `.dmg` | it must be let through in System Settings, once; the site says how. (Apple's approval needs the yearly fee, which the owner does not pay) |

On mumecockpit.com's start page the three systems' marks go to an install page of ours (Windows, Mac) or to GitHub
(Linux): the web's stage 106, `docs/decisions/0214-the-desktop-app-on-the-site.md`. The pages' files lie in the release
`native-latest` under names without a version; `native-release.yml` puts them there.

## Steps

**1. The ground, one session, before any other begins.** (Done 2026-12-23. Put off to
step 2: the function that installs an update; its shape comes with the update.) Started side by side too
early, the systems would each take `app/` apart in their own way.

- The folders, with a CLAUDE.md and a progress.md for each system that a session can start from.
- The system's part out of `app/` behind the one list of functions. Linux filled
  in; Windows and macOS as stubs that compile and say what is missing.
- The scenes and `reference/`, and the tool that compares.
- A workflow at GitHub that builds all three and runs what runs. It must not touch the web's
  deploy (`v*` tags only), and publishes nothing.
- ANGLE looked at just far enough to know that the list of functions holds for a Mac.
- The owner's app is the same after it: pictures, checks, and the pace beside the build before.

Done when Linux is green and the other two compile.

**2. Side by side, a session and a worktree each**, on branches `native/<system>`:

- Linux: the package on an old glibc, X11 and other desktops, and **the update**
  (shared code: the others take it from `main`). The owner's launcher starts the installed app.
- Windows: a build that starts, its pictures, a virtual machine here, the installer.
- macOS: ANGLE and shared pictures first, then the same. Built at GitHub; a borrowed Mac later.
  The app gets the free local (ad hoc) signature that Apple's processors ask for.

They meet in `main` often and in small pieces; what changes `app/` goes first.

**3. Get Desktop** on the site with the systems that are out, and the first release.
