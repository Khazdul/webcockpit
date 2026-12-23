# 0214 — The desktop app on the site

- Status: Accepted (2026-12-23), stage 106.
- Context: the desktop app is out for Linux, Windows and macOS (0.1.0). The site shall show it, and people who
  are not used to computers shall get past the warnings of an unsigned app.

## Decision

1. **Beside the menu, not in it:** "Also on your desktop" over three marks at the top right (the owner's pick 7a after four
   rounds), the visitor's own system brighter. Links outside the frame stack; D on the menu opens the visitor's own. Gone on
   touch devices, beside any other box than the menu, and in narrow windows.
2. **Linux goes to GitHub's `releases/latest`**, Windows and Mac to `/windows` and `/mac`: static pages with no script, as
   `/latency`. The pictures of the steps are drawn in HTML, with a ring where to press.
3. **Links without a version:** `native-release.yml` also puts each system's file in the release `native-latest` under a name that
   never changes (`MUME-Cockpit-setup.exe`, `MUME-Cockpit-macos-arm64.dmg`, `MUME-Cockpit-x86_64.AppImage`). Not
   `releases/latest/download/`: a system that failed is left out of a release, and its link would answer 404.

## Consequences

- `releases/latest` is the app's as long as the web client has no releases of its own at GitHub.
- While a file is replaced in `native-latest` its link answers 404 for some seconds.
- The words of the systems' dialogs change with their versions: `public/windows.html` and `public/mac.html` are to be looked at then.
