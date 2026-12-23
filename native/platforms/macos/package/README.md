# The Mac app's package

- `build.sh`: "MUME Cockpit.app" and its `.dmg`, on a Mac. `check.sh`: tries them. GitHub runs both at each push.
- Signed with the free local signature (ad hoc). Apple has not approved it, so a Mac that fetched it from the web
  stops it the first time: open it once, then **System Settings > Privacy & Security > Open Anyway**.
- `icon.png`: the web's `public/favicon.svg` on a dark plate.
