#!/bin/bash
# Stage 102: the released v0.31.6 against today's main, one interleaved series (the sum of stages 92-101, which
# were each measured against "main at the time"). The ruler is the project's: server socket write -> the client's
# Wayland commit that carries the text (rule W for Firefox, S3 for Chromium: reduce-102.mjs), headed windows on
# workspace 9, production builds under vite preview, `balanced`, mains, the screen unlocked.
#
# Builds (~/.cache/webcockpit-latency/s102/dist-<name>, each with a <name>.commit beside it):
#   rel   the tag v0.31.6, with ITS OWN default settings: the settings record of version 12 (default-settings.json,
#         byte-equal to v0.31.6's defaultSettings()), the caret's blink on. What a 0.31.6 user has.
#   main  today's main with its defaults (version 13: default-settings-v13.json, the caret's blink off).
#   s3    trial/102-s3 = main + one change: no weather page path where the canvases draw on the GPU (Chromium,
#         WebKit), as before stage 95. Cell D only.
# The only difference between the two default records is appearance.cursorBlink and the version (checked here: the
# record a default cell stores must equal the build's defaults file, or the block aborts).
#
# Cells (label `<cell>.<build>`):
#   A  Firefox (the system's, default prefs), the default page (all four panes, weather on, the fixture's clear sky,
#      the game clock seeded to 12:00), unprompted text: a look reply with Char.Vitals every 0.3-0.6 s.
#   B  as A, the reply 45 +- 15 ms after a typed `l` + Enter (wtype through the compositor): WC_LOOP=1 WC_DELAY=45
#      WC_JITTER=15 WC_KEYS=wtype, as series-96/97/98/99.
#   C  Chromium, things moving: the Timers pane on with the Pulse signal and one timer pulsing through the whole run,
#      four spell timers counting down (WC_STONES=1), a group-mate's vitals 3 times a second (WC_GROUP_HZ=3). Weather
#      off as in M51 (C_WEATHER=on for the default weather). NOT M51's pulse state: that needed the bench branches'
#      `tm-warn` switch, which neither plain main nor v0.31.6 has. Here the pulse comes from the builds' own settings:
#      timers.warnAt 60 (the largest choice), the Buffs group on, and the 60 s buff `second wind`, whose start line
#      the page gets as a WebSocket message 2.5 s after the connection (WC_SETUP wraps the page's socket; the bench's
#      server cannot send it without a change to commit-bench.mjs). So one timer pulses (two animations), not four,
#      and the run is NC (80) sends: the timer is gone after 60 s. C_PULSE=0: no injected line (timers and group only).
#   D  Chromium, the default page as A (weather on, a still day), unprompted text.
# Each default-page run: N (200) sends; no idle phase (the watts are the sends phase's, RAPL package).
#
# Plan: 10 blocks, one build a block (one preview on port 5522), palindromic by build, so every build's blocks are
# centred on the series' middle and rel/main are ABBA twice:
#   rel main s3 main rel | rel main s3 main rel
# rel: A4 B4 C2 D2, main: A4 B4 C2 D4, s3: D4 = 30 runs. The runs are shuffled within a block, once: the order is
# kept in s102/series-102.plan (REPLAN=1 draws a new one), so DRY=1 shows the order that will run.
# Before every run: mains, unlocked, workspace 9, `balanced` (else STOP: the series ends), then the foreign-load
# guard (guard-m61.sh: a process outside the bench over 20 % of a core for 5 s makes it wait, 10 tries, then STOP).
# Before and after every block: Hyprland's idle CPU on workspace 9 (STOP over 3 %).
#
#   DRY=1 notes/research/latency/series-102-release.sh      the plan and the time, nothing run
#   notes/research/latency/series-102-release.sh            the series (log: s102/series-102.log)
#   SMOKE=1 notes/research/latency/series-102-release.sh    every cell once per build, 8 sends, headed: checks only
#   BLOCKS="6 7 8 9 10" ...                                 only these blocks of the plan (after a STOP)
# Reduce: node notes/research/latency/reduce-102.mjs  (run by this script at the end -> s102/series-102-reduced.txt)
#
# W102_SERIES=m68 (M68, 2026-12-10, the follow-up to cell D's "s3 - main" hint): cell D only, today's main against
#   feat  feat/102-page-path-gecko-only = main + the weather's page path in Gecko only (ADR 0195's addendum of
#         stage 102): Chromium draws on the placeholders always, the page's pair hidden from the start.
# six runs a side. Its own stage dir (~/.cache/webcockpit-latency/s102b, or $S102; the two defaults files copied
# from s102), its own block names (w102b-NN-<build>), plan and log (s102b/series-m68.*), so M67's files stay as
# they are. Seven blocks, ABBA by build three times over (the single runs at the ends are the halves of an A block):
#   main | feat feat | main main | feat feat | main main | feat feat | main
# so both builds' runs have the same mean position in the series. Everything else (the cell, the preconditions,
# the guard, the verifies, DRY, SMOKE, BLOCKS) is the release series'. dist-feat may be built from an earlier
# commit of the branch as long as nothing that ships differs (tool and doc commits after the build are fine).
#   W102_SERIES=m68 DRY=1 notes/research/latency/series-102-release.sh
#   W102_SERIES=m68 notes/research/latency/series-102-release.sh     (-> s102b/series-m68-reduced.txt)
cd "$(dirname "$0")/../../.." || exit 1
SELF=notes/research/latency/series-102-release.sh
SERIES=${W102_SERIES:-release}
FEAT_BRANCH=feat/102-page-path-gecko-only
case $SERIES in
  release) S=${S102:-$HOME/.cache/webcockpit-latency/s102} TAG=102 PREFIX=w102 BUILDS="rel main s3";;
  m68) S=${S102:-$HOME/.cache/webcockpit-latency/s102b} TAG=m68 PREFIX=w102b BUILDS="main feat";;
  *) echo "unknown W102_SERIES $SERIES (release, m68)" >&2; exit 1;;
esac
N=${N:-200}
NC=${NC:-80}
REL_COMMIT=8a1eeec5   # v0.31.6

# ------------------------------------------------------------------ one block
if [ -n "$W102_BLOCK" ]; then
  S93=$S
  . notes/research/latency/series-93-lib.sh
  PORT=${W102_PORT:-5522}
  [ "$PORT" != 5173 ] || exit 1
  build=${W102_BUILD:?}
  case $build in
    rel) series_init "$W102_BLOCK" "$S/dist-rel";;
    main) series_init "$W102_BLOCK" "$S/dist-main" v13;;
    s3) series_init "$W102_BLOCK" "$S/dist-s3" v13;;
    feat) series_init "$W102_BLOCK" "$S/dist-feat" v13;;
    *) echo "unknown build $build" >&2; exit 1;;
  esac
  WANT_PROFILE=balanced
  SERIES_NOTE="stage 102 / build $build: dist-$build = $(cat "$S/dist-$build.commit" 2>/dev/null) / settings v${SETTINGS_V:-12} (the build's own defaults) / profile balanced / no idle phase / the machine must be at rest"
  # The defaults files are the builds' own (never made here: the lib would make the old one from main's source).
  for f in default-settings.json:12:true default-settings-v13.json:13:false; do
    IFS=: read -r name ver blink <<< "$f"
    [ "$(jq -c '[.version, .appearance.cursorBlink]' "$S/$name" 2>/dev/null)" = "[$ver,$blink]" ] || { echo "ABORT: $S/$name is not the version $ver defaults (blink $blink); copy it from s93" >&2; exit 1; }
  done
  # Pane states: def = the build's defaults untouched; tmp = + the Timers pane, the Pulse signal, ending soon at
  # 60 s, the Buffs group on (cell C).
  eval "$(declare -f state_filter | sed '1s/state_filter/lib_state_filter/')"
  eval "$(declare -f state_panes | sed '1s/state_panes/lib_state_panes/')"
  state_filter() { case $1 in def) lib_state_filter all-on;; tmp) echo "$(lib_state_filter all-on) | .panes.timers.on=true | .timers.signal=\"pulse\" | .timers.warnAt=60 | .timers.groups.buff.enabled=true";; *) lib_state_filter "$1";; esac; }
  state_panes() { case $1 in def) lib_state_panes all-on;; tmp) echo "character,timers,group,comm,map";; *) lib_state_panes "$1";; esac; }
  BLINK=; [ "$build" != rel ] || BLINK=on
  # A default cell's stored record must be the build's defaults, byte for byte.
  [ "$(defaults_json | jq -cS .)" = "$(defaults_json | jq -cS "$(WC_BLINK=$BLINK WC_WEATHER=on state_filter def)")" ] || { echo "ABORT: the default cell's record is not $build's defaults" >&2; exit 1; }
  defaults_json | jq -e "$(WC_BLINK=$BLINK WC_WEATHER=off state_filter tmp)" > /dev/null || { echo "ABORT: the tmp state's filter fails on $build's defaults" >&2; exit 1; }
  # The verify, on top of the lib's: which weather canvases show (page pair or placeholders; a build from before
  # ADR 0194 has no placeholders: phAll 0), the pulse's and the group fills' animations, no trial switch.
  VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); const an = document.getAnimations(); const st = (l) => l.reduce((o, a) => ((o[a.playState] = (o[a.playState] ?? 0) + 1), o), {}); const n = (q) => document.querySelectorAll(q).length; return { ...base, w102: { wx: { page: n('.wc-weather-layer:not([hidden])'), ph: n('.wc-weather-ph:not([hidden])'), phAll: n('.wc-weather-ph') }, pulsing: n('.is-pulse'), pulse: st(an.filter((a) => (a.animationName || '').startsWith('wc-tm-pulse'))), fills: st(an.filter((a) => a.transitionProperty === 'transform' && a.effect?.target?.classList?.contains('wc-gp-fill'))), anims: an.length, tmRows: n('.wc-tm-chip, .wc-tm-rc'), pulseLine: window.__w102Pulse ? Math.round((Date.now() - window.__w102Pulse) / 1000) : null, trialLS: localStorage.getItem('wc-trial'), at: Math.round(performance.now()) } };"
  # Cell C's pulsing timer: the start line of `second wind` (60 s, src/timers/data/affects.ts, the same file in both
  # builds) as a message on the page's own socket, 2.5 s after it opened (after the login and the bench's stones).
  PULSE_SETUP='const B = window.WebSocket; window.WebSocket = class extends B { constructor(u, p) { super(u, p); this.addEventListener("open", () => setTimeout(() => { const b = new TextEncoder().encode("\r\nYou feel a surge of energy as you gain a second wind.\r\n"); this.dispatchEvent(new MessageEvent("message", { data: b.buffer })); window.__w102Pulse = Date.now(); }, 2500)); } }; return "pulse line armed";'
  GUARD=$REPO/notes/research/latency/guard-m61.sh
  eval "$(declare -f run | sed '1s/run/lib_run/')"
  stop() { echo "# STOP: $*" >> "$OUT"; echo "STOP: $*" >&2; exit 1; }
  run() {
    local label=$1 bad g rc log
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, before $label"
    g=$("$GUARD" $$ $W102_ROOT 2>&1); rc=$?
    echo "$g" | sed 's/^/# guard /' >> "$OUT"
    [ $rc -eq 0 ] || stop "foreign load before $label"
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, before $label"
    case $label in *" C."*) export WC_STONES=1; [ "$C_PULSE" = 0 ] || export WC_SETUP="$PULSE_SETUP";; esac
    lib_run "$@"
    unset WC_STONES WC_SETUP
    log=$DUMPS/$(echo "$label" | tr ' /' '__').out
    [ -s "${log%.out}.json" ] || echo "# INVALID: no dump (the bench failed; see $log)" >> "$OUT"
    # Both verifies (after the warm-up, at the end) must show the build and the cell.
    local both; both() { [ "$(grep -c -- "$1" "$log")" -ge 2 ]; }
    both '"trialLS":null' || echo "# INVALID: a trial switch is set, or a verify is missing" >> "$OUT"
    case $build in
      rel) both '"phAll":0' || echo "# INVALID: weather placeholders in the page: not the v0.31.6 build" >> "$OUT";;
      *) case " $* " in *" WC_WEATHER=off "*) ;; *) both '"phAll":2' || echo "# INVALID: no weather placeholders: not a build with the page path" >> "$OUT";; esac;;
    esac
    case $build in s3|feat) both '"wx":{"page":0,"ph":2,' || echo "# INVALID: $build in Chromium is not on the placeholders at both verifies" >> "$OUT";; esac
    case $label in *" C."*) [ "$C_PULSE" = 0 ] || both '"pulsing":[1-9]' || echo "# INVALID: no timer pulsing at both verifies (cell C)" >> "$OUT";; esac
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, after $label"
  }
  CMD="WC_LOOP=1 WC_DELAY=45 WC_JITTER=15 WC_KEYS=wtype"
  DEF="WC_WEATHER=on WC_CLOCK=day WC_GMCP=vitals"
  for spec in ${W102_RUNS:?}; do
    cell=${spec%%:*} i=${spec#*:}
    case $cell in
      A) c=firefox ps=def n=$N kv="$DEF";;
      B) c=firefox ps=def n=$N kv="$DEF $CMD";;
      C) c=chromium ps=tmp n=$NC kv="WC_WEATHER=${C_WEATHER:-off} WC_CLOCK=day WC_GMCP=vitals WC_GROUP_HZ=3";;
      D) c=chromium ps=def n=$N kv="$DEF";;
      *) echo "unknown cell $cell" >&2; exit 1;;
    esac
    [ "$build" != s3 ] || [ "$cell" = D ] || { echo "s3 runs cell D only" >&2; exit 1; }
    # shellcheck disable=SC2086
    plan "$BLOCK r$i $c $cell.$build" "$c" "$ps" "$n" $kv ${BLINK:+WC_BLINK=on}
  done
  # For the caller's sum: the lib's seconds, the guard's 5 s a run.
  [ -z "$DRY" ] || echo "W102_SECONDS=$(($(plan_seconds) + 5 * ${#PLAN[@]}))"
  series_run
  exit
fi

# ----------------------------------------------------------------- the series
PLANF=$S/series-$TAG.plan
LOG=$S/series-$TAG.log
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
mkdir -p "$S"
# block specs in order: build:cells
SPECS=("rel:A B C" "main:A B C D" "s3:D D" "main:A B D" "rel:A B D" "rel:A B D" "main:A B D" "s3:D D" "main:A B C D" "rel:A B C")
[ "$SERIES" != m68 ] || SPECS=("main:D" "feat:D D" "main:D D" "feat:D D" "main:D D" "feat:D D" "main:D")
# One line a block: name, build, the runs in their order as cell:round.
shuffled() { printf '%s\n' $1 | shuf | awk '{ n[$1]++; printf "%s%s:%d", sep, $1, n[$1]; sep = " " } END { print "" }'; }
if [ -n "$SMOKE" ]; then
  PLANF=$S/series-$TAG-smoke.plan LOG=$S/series-$TAG-smoke.log N=${SMOKE_N:-8} NC=${SMOKE_N:-8}
  if [ "$SERIES" = m68 ]; then printf '%s\t%s\t%s\n' ${PREFIX}smoke-main main "D:1" ${PREFIX}smoke-feat feat "D:1" > "$PLANF"
  else printf '%s\t%s\t%s\n' w102smoke-rel rel "A:1 B:1 C:1 D:1" w102smoke-main main "A:1 B:1 C:1 D:1" w102smoke-s3 s3 "D:1" > "$PLANF"; fi
elif [ ! -s "$PLANF" ] || [ -n "$REPLAN" ]; then
  i=0
  for spec in "${SPECS[@]}"; do
    i=$((i + 1)); b=${spec%%:*}
    printf '%s\t%s\t%s\n' "$(printf '%s-%02d-%s' $PREFIX $i "$b")" "$b" "$(shuffled "${spec#*:}")"
  done > "$PLANF"
fi
mapfile -t PLAN_LINES < "$PLANF"
want_block() { [ -z "$BLOCKS" ] && return 0; case " $BLOCKS " in *" $1 "*) return 0;; esac; return 1; }

locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
bat() { cat /sys/class/power_supply/BAT*/status 2>/dev/null | paste -sd, -; }
state() { echo "bat=$(bat) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
# Why the series may not start or go on; empty when it may.
unfit() {
  local why=
  case "$(bat)" in *Discharging*) why="on battery";; esac
  [ "$(locked)" = no ] || why="${why:+$why, }screen locked (LockedHint=$(locked))"
  [ "$(powerprofilesctl get)" = balanced ] || why="${why:+$why, }power profile $(powerprofilesctl get), not balanced"
  echo "$why"
}
# The builds: there, and what the plan says they are.
builds_ok() {
  local ok=0 b built
  for b in $BUILDS; do
    [ -f "$S/dist-$b/index.html" ] && [ -s "$S/dist-$b.commit" ] || { echo "no $S/dist-$b or its .commit"; ok=1; }
  done
  [ $ok -eq 0 ] || return 1
  for b in $BUILDS; do
    case $b in
      rel) grep -q "^v0.31.6 $REL_COMMIT " "$S/dist-rel.commit" || { echo "dist-rel.commit does not say v0.31.6 $REL_COMMIT"; ok=1; };;
      main) grep -q "^main $(git rev-parse --short=8 main) " "$S/dist-main.commit" || { echo "dist-main.commit is not main ($(git rev-parse --short=8 main)): rebuild"; ok=1; };;
      s3)
        grep -q "^trial/102-s3 $(git rev-parse --short=8 trial/102-s3) " "$S/dist-s3.commit" || { echo "dist-s3.commit is not trial/102-s3 ($(git rev-parse --short=8 trial/102-s3)): rebuild"; ok=1; }
        [ "$(git diff --name-only main trial/102-s3)" = src/weather/worker/engine.ts ] || { echo "trial/102-s3 is not main + the one change in engine.ts (main moved? rebase the trial)"; ok=1; };;
      feat)
        # The branch on top of today's main; the build from it or from an earlier commit of it with the same shipped files.
        built=$(awk -v r="$FEAT_BRANCH" '$1 == r { print $2 }' "$S/dist-feat.commit")
        [ -n "$built" ] || { echo "dist-feat.commit does not say $FEAT_BRANCH"; ok=1; continue; }
        [ "$(git merge-base main "$FEAT_BRANCH")" = "$(git rev-parse main)" ] || { echo "$FEAT_BRANCH is not on top of main (main moved? rebase)"; ok=1; }
        git merge-base --is-ancestor "$built" "$FEAT_BRANCH" 2> /dev/null || { echo "dist-feat's commit $built is not on $FEAT_BRANCH: rebuild"; ok=1; continue; }
        git diff --quiet "$built" "$FEAT_BRANCH" -- src public index.html package.json package-lock.json vite.config.ts tsconfig.json || { echo "$FEAT_BRANCH changed what ships since dist-feat ($built): rebuild"; ok=1; }
        git diff --quiet main "$built" -- src/weather && { echo "dist-feat's commit $built has main's src/weather: not the change"; ok=1; };;
    esac
  done
  return $ok
}

if [ -n "$DRY" ]; then
  t=0 k=0 runs=0
  for line in "${PLAN_LINES[@]}"; do
    IFS=$'\t' read -r name b r <<< "$line"; k=$((k + 1))
    want_block $k || continue
    out=$(env DRY=1 S102="$S" W102_BLOCK="$name" W102_BUILD="$b" W102_RUNS="$r" N="$N" NC="$NC" "$SELF") || { echo "$out"; exit 1; }
    s=$(echo "$out" | sed -n 's/^W102_SECONDS=//p')
    echo "block $k $name: $(echo "$r" | wc -w) runs, about $(((s + 30) / 60)) min"
    echo "$out" | grep '^  '
    t=$((t + s + 30)); runs=$((runs + $(echo "$r" | wc -w)))
  done
  echo "stage 102${SMOKE:+ SMOKE}: $runs runs in ${BLOCKS:+blocks $BLOCKS of }${#PLAN_LINES[@]} blocks, about $((t / 60)) min with the guard (5 s a run) and Hyprland's idle checks (2 x 12 s a block); N=$N, NC=$NC; plan $PLANF"
  echo "now: $(state); unfit: $(unfit | sed 's/^$/no/'); builds: $(builds_ok > /dev/null 2>&1 && echo ok || echo "NOT ready ($(builds_ok 2>&1 | paste -sd';' -))")"
  exit 0
fi

b=$(builds_ok) || { echo "ABORT: $b" >&2; exit 1; }
for t in wtype jq hyprctl powerprofilesctl shuf node; do command -v $t > /dev/null || { echo "ABORT: $t is missing" >&2; exit 1; }; done
[ ! -e "$S/MEASURING" ] || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
u=$(unfit); [ -z "$u" ] || { echo "ABORT: $u" >&2; exit 1; }
echo "stage 102${SMOKE:+ smoke} $(date -Is) pid $$" > "$S/MEASURING"
trap 'rm -f "$S/MEASURING"' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
echo "# $(date -Is) stage 102${SMOKE:+ SMOKE} start  $(state)  $(firefox --version) / $(chromium --version) / $(uname -r)  $(for b in $BUILDS; do printf '%s %s | ' "$b" "$(cat "$S/dist-$b.commit")"; done) N=$N NC=$NC${BLOCKS:+ BLOCKS=$BLOCKS}" | tee -a "$LOG"
k=0
for line in "${PLAN_LINES[@]}"; do
  IFS=$'\t' read -r name b r <<< "$line"; k=$((k + 1))
  want_block $k || continue
  u=$(unfit); [ -z "$u" ] || { echo "# $(date +%T) STOP before $name: $u" | tee -a "$LOG"; exit 1; }
  h=$(HYPR_IDLE_WS=9 $HYPR 10 3) || { echo "# $(date +%T) STOP before $name: $h" | tee -a "$LOG"; exit 1; }
  # A block run before (a STOP): its files kept aside.
  if [ -e "$S/$name.txt" ]; then old=$S/$name.aborted-$(date +%H%M%S); mkdir -p "$old"; mv "$S/$name.txt" "$S/$name.log" "$S/$name" "$old/" 2> /dev/null; echo "# $name was there: moved to $old" | tee -a "$LOG"; fi
  echo "# $(date +%T) block $k $name ($r)  $(state)  $h" | tee -a "$LOG"
  env S102="$S" W102_BLOCK="$name" W102_BUILD="$b" W102_RUNS="$r" W102_ROOT=$$ N="$N" NC="$NC" "$SELF" > "$S/$name.log" 2>&1 || { echo "# $(date +%T) STOP: $name failed ($(tail -1 "$S/$name.log")); go on with BLOCKS=\"$(seq -s' ' $k ${#PLAN_LINES[@]})\"" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $name ended  $(state)  $(HYPR_IDLE_WS=9 $HYPR 10 3)  INVALID lines: $(grep -c '^# INVALID' "$S/$name.txt")" | tee -a "$LOG"
done
echo "# $(date -Is) stage 102${SMOKE:+ SMOKE} end  $(state)" | tee -a "$LOG"
red=$S/series-$TAG${SMOKE:+-smoke}-reduced.txt
S102="$S" W102_PLAN="$PLANF" node notes/research/latency/reduce-102.mjs > "$red" 2>&1
echo "reduced: $red" | tee -a "$LOG"
