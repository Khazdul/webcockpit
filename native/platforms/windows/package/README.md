# The installer

`setup.iss` (Inno Setup, which GitHub's Windows has) makes `MUME-Cockpit-<version>-setup.exe`:
for the player alone, in `%LOCALAPPDATA%\Programs\MUME Cockpit`, without an administrator. It
is one program with `assets\` beside it; ANGLE and the C library are inside the program.
The shortcut starts it with `--cloud https://mumecockpit.com`, as the owner's on Linux.

- Taking the app away leaves `%APPDATA%\mumecockpit` (the player's own) and its entry in the Credential Manager.
- It is not signed: Windows warns ("More info", "Run anyway") until it is signed and known.
- `check.sh`: installs it silently, draws a scene with what was installed, puts it over an app that is open, and takes it away.
