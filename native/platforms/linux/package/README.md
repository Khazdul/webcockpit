# The Linux package

One file, `MUME-Cockpit-x86_64.AppImage` (about 50 MB), for every desktop with glibc 2.28 (2018) or newer.

- `old-system.sh <folder>`: builds the program in a container of an old system (docker; at GitHub, for
  this laptop has none).
- `build.sh <program> <out.AppImage>`: the program without its debug information, `public/`'s fonts, map,
  portraits and tokens, the licences, the icon and the menu entry, behind a pinned AppImage runtime.
- `licences.mjs`: the licences of the crates built in.
- `../../../../.github/workflows/native-linux.yml` runs both at each push of `native/linux` and `main`, and tries
  the package. It publishes nothing; its artifact is pictures.

An AppImage needs FUSE's `fusermount` on the system. Without it: `APPIMAGE_EXTRACT_AND_RUN=1 ./MUME-Cockpit-x86_64.AppImage`.
The app updates itself in place (`../../../spec.md` 6b): the file keeps its name, with no version in it.
