# What is given out for Windows

`build.sh <mumecockpit.exe> <out folder>` makes both (at GitHub: it needs Inno Setup and 7-Zip):

- `MUME-Cockpit-<version>-setup.exe`, the installer (`setup.iss`): for the player alone, in
  `%LOCALAPPDATA%\Programs\MUME Cockpit`, without an administrator.
- `MUME-Cockpit-<version>-windows-x86_64.zip`: what an installed app updates itself with (`windows-x86_64` for `../../../tools/release.mjs`).

In the folder: one program, with ANGLE and the C library inside it, and `assets-<version>\`, so that two versions stand
side by side (`../src/package.rs`: how a new one is put in place, and back). An app counts as a package when `unins000.exe` lies
beside it; it then goes to the real account service by itself.

- An app that is open is ended first, and saves: by the installer through Windows (Restart Manager), by the uninstaller through
  the window of `../src/ending.rs`. `taskkill` is not enough: in a game the app answers it with a question.
- Taking the app away leaves `%APPDATA%\mumecockpit` (the player's own) and its entry in the Credential Manager.
- It is not signed: Windows warns ("More info", "Run anyway") until it is signed and known.
- `check.sh`: installs, draws a scene with what was installed, installs over an app that is open, takes it away in the middle of a game.
  `../tools/update.mjs`: the update with the packages themselves, and three that go wrong. Both only where the app is not installed.
