# Stage 92: The latency report

**Status: Owner testing** (2026-12-04). ADR 0189.

## Goal

A small public report for the MUME community about the time from a key
press to the text on the screen, and a short section on the About page
that links to it and says which browser settings to use. The readers are
PvP players, not developers: plain words, from square zero, with tt++ in
the kitty terminal as the reference. The numbers come from
`notes/research/latency/` (README §1, §3, §4 and
`series-2026-12-04-report.txt`) and nowhere else.

## As built

1. **The report** `public/latency.html`: one static file with no script,
   inline `<style>`, charts as inline SVG, fonts from `public/fonts`
   (Cinzel, Cormorant Garamond, DejaVu Sans Mono), no request outside the
   site except the link to the source. Served at `/latency.html` by the
   dev server and at `/latency` on Cloudflare (`html_handling`;
   `/latency.html` redirects there); `public/_headers` gives `/latency`
   `Cache-Control: no-cache`. `vite build` copies it to `dist/` unchanged.
   Order: the short answer; the five waits (a timeline to scale); the
   WebSocket against telnet; how a terminal and a browser draw (a sketch);
   three charts (a typed command, text nobody asked for, power); what you
   can do; how we tested; what we have not measured; the full tables.
2. **About** (`src/chrome/frames/about.tsx`): a section `RESPONSE TIME`
   (rail letter R) after `BUILT FOR PVP`: the finding, the Firefox setting
   with its steps and caveat, the Chromium line, what WebCockpit's own
   settings do, and the link `latency.html` (a site file in `LINK_RE` /
   `LOCAL_FILES`, a new tab). `about:config` and `layout.frame_rate` are
   `cmd` tokens (the terminal font), not links.
3. **Tests**: `tests/unit/about-leaf.test.tsx` and
   `tests/unit/chrome-frames.test.tsx` (eleven sections, the letter R, the
   new link and `cmd` tokens), `tests/e2e/about.spec.ts` (the section, the
   link, `/latency.html` answers 200 with its `<h1>` and no `<script`),
   `tests/e2e/phone-credits-about.spec.ts` (eleven pills).

## Where the report departs from the plan

- **"The client sends it, about 1–3 ms"** is not in the measurements. The
  series has key → command on the link for an injected key: about 7 ms in
  kitty and 9–12 ms in the browsers (medians), the injecting tool
  included, and the tool differs per client. The report says so and gives
  no number for this wait.
- **The server's pulse.** Measured: 45–323 ms from send to reply at the
  login prompt with a 31 ms ping. "About every 250 ms" and "most commands
  wait for it" are not measured; the report says the spread suggests about
  a quarter of a second and that the game itself was not measured.
- **Runs.** The raw file of the report series has 27 runs (README §4 says
  26); the report says 27, and "more than 50 earlier runs" (the night
  series has 51).
- **`#weather`** has no on/off form (`#weather demo` / `stop` only), so
  the report names the Settings switches only: Settings → Weather effects
  → Weather effects, and Settings → Text input → Cursor blink.
- **Charts** draw the middle of a range where a client has several runs
  and print the range beside it. Chart A shows the whole key → picture
  time with the stand-in server's 40 ms shaded. The Chromium flag is not
  in chart B (not measured in that scene).
- **tt++ 2.02.61** is the installed version (`tt++ -V`); it is not in the
  raw file's first line.

## Tasks

- [x] Read the investigation and the raw series
- [x] The report page, charts, phone layout
- [x] `/latency` header rule; the build carries the file
- [x] The About section, link and `cmd` tokens
- [x] Unit and e2e tests
- [x] ADR 0189
- [x] Mudlet 5.1.2 added (README §5, `series-2026-12-04-mudlet.txt`): a row
      in the three charts and both tables, the prose, one clause in About;
      ADR 0189 addendum
- [x] Review loop (2026-12-04 evening): two reviewers, two rounds each
      plus a last claims check; three more series (41 + 18 runs and a
      9-run trial); the page rebuilt in two layers from a generator;
      ADR 0189 second addendum; `notes/research/latency/review/`
- [ ] The owner's reading and feedback

## Test guide (owner)

1. Open `http://localhost:5173/latency.html` (restart the dev server
   first if it is an old one). Read it once as a player would, on the
   computer and on the phone.
2. Open About from the start page and press `R` (Response time). Follow
   the link `latency.html`: it opens the report in a new tab.

After the review loop the page is a different one: read it again from the
top. New things to judge: the first box (four answers), the scale figure,
the box "What we found in WebCockpit itself" (it says in public that part
of the delay is ours and not yet understood), and the section on what
earlier versions got wrong.

Feedback wanted:

- **Tone and level.** Is it simple enough for a player who is not a
  developer? Is anything still jargon?
- **Length.** It should take about five minutes down to "What you can
  do". Too long, too short, anything to cut?
- **The recommendation.** Is "Firefox with `layout.frame_rate` 0, with
  these caveats" worded as you want it? Is "we do not recommend" right for
  the Chromium flag?
- **The pulse.** The report says "roughly a quarter of a second" as what
  the spread suggests, not as a fact. If you know MUME's pulse, say how
  you want it put.
- **The charts.** Are three the right ones, and do the "What this says"
  lines say what you would say?
- **The About section**: the heading (`RESPONSE TIME`), its place and
  its length.

## Feedback
**2026-12-04, evening (after the review loop).** The owner's direction:

- The report and the About text are **not to be published yet**. See the
  report as a working paper for ourselves: it tells us the conditions we
  work under. Both may be rewritten from scratch once the improvement work
  has landed, depending on where the numbers are then.
- Next: a long investigation session that tries the improvement paths
  found (`notes/research/latency/webcockpit-ideas.md`) and others that
  turn up, to improve the response time where it can be improved.

Consequence for releases: `main` carries the `RESPONSE TIME` section in
About and `public/latency.html`, unpushed. **No release from `main` until
the owner has decided what happens to them** (publish, rewrite, or take
the section and the link out of the release).

