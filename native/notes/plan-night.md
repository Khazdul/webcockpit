# Plan: as much of the web client as possible (from the night to 2026-12-23)

The owner, 2026-12-22 evening: the desktop app is to be as near the whole web
client as it can be. What is a quirk of the web rather than of worth is not
copied; write down what is left out and why. They want something to try in
the morning: only builds that passed the checks go to `app/target/release`.

Order: Comm, Timers; the panes' gears and the rest of Settings; editing of
profiles, then of scripts; History and playing of runs. Later: Statistics,
Spotlights, weather and balloons and motion in the menus, Community, export
and import. Accounts are made and recovered on the web site (its check needs
a browser).

Added by the owner at 23:15: the app is counted in the web client's usage
statistics as any client (the heartbeat, ADR 0147), looks can be chosen in
the app, and others' looks show in every pane that has them.

Allowed: push of `main` after each step that is reviewed and tested, this
night (the owner, 2026-12-22 22:45); writing chosen looks (`looks`,
`lookImage`) to the account and reporting the character's look, race and sex
to the shared directory as the web does, after it is tried on a local service
(the owner, 2026-12-22 about 23:20). Not allowed without the owner's word:
- writing scripts' code to the real account (built and tried locally, off in
  `REAL` until then);
- any other new kind of data written there; `native-v…` or `v…` tags;
- the official latency series (it takes the screen and the keyboard).

Morning report: what is new, what to try, what is not verified, what waits.

Asked by the owner at the same time: a general look for what may have been
missed, like the statistics and the panes' settings. Done twice: now
(`notes/parity.md`, a work list; the small ones of worth are built in the
night) and again when the rest is in, by someone who has not built it, in the
app itself, next to the web client.

Allowed by the owner at about 23:50: the app may save a character's progress
(the kind `character`, ADR 0180) in the account as the web does. The
Characters page is built too. Tried on a local service before it is opened.

The owner asked at 00:35 whether the weather with the balloons is in the
night's plan. It was put under "Later". It is now next in line: it starts when
a builder is free, in this order: the weather over the game and the panes'
backgrounds (the web's own engine in src/weather/worker, in a GL context of
its own as the map has), the start page's sky, the balloons. The game's text
never waits for it, it can be turned off, and it goes in only when that is
measured.
