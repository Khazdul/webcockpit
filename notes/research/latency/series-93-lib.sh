# Helpers for the stage 93 measurement series. Sourced by series-93-*.sh:
#
#   . "$(dirname "$0")/series-93-lib.sh"
#   series_init m1 "$S93/dist-base"      # block name, production build to serve on 5412
#   series_init m9 "$S93/dist-final" v13 # ... and the settings version of that build (its own defaults file)
#   plan "M1 r1 firefox0 minus-map" firefox0 minus-map 120 [KEY=VALUE ...]
#   series_run                            # checks, desk setup, every planned run, teardown
#
# DRY=1 prints the planned runs and the estimated time and touches nothing.
# HEADLESS=1 (stage 99, smoke checks only, no figures): the browsers headless (MOZ_HEADLESS, Chromium --headless), and
# the desk left alone (no brightness, no workspace switch, no power profile). Its watts mean nothing.
#
# A production build has no `window.__wc` (main.ts sets it under import.meta.env.DEV only), so
# the page's settings are put in IndexedDB before the page is loaded again (the bench's WC_PRE):
# the complete default settings record with the pane state's changes (`pre_script`).

S93=${S93:-$HOME/.cache/webcockpit-latency/s93}
REPO=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)
BENCH=$REPO/notes/research/latency/commit-bench.mjs
PORT=5412
BRIGHT_FILE=$HOME/.cache/webcockpit-latency/brightness.saved
BRIGHT=10
PROFILE_FILE=$HOME/.cache/webcockpit-latency/power-profile.saved
BENCH_WS=${BENCH_WS:-9}
WARM=${WARM:-15}
PLAN=()

# ---------------------------------------------------------------- the machine

bat() { cat /sys/class/power_supply/BAT*/status 2>/dev/null | paste -sd, -; }
# (hyprlock does not set LockedHint when it is started without logind: seen 2026-12-23, a series ran under it.)
locked() { if pgrep -x hyprlock >/dev/null; then echo yes; return; fi; loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
workspace() { hyprctl activeworkspace | head -1 | cut -d' ' -f2; }
profile() { powerprofilesctl get 2>/dev/null; }
# The load line (review r5/r6): the busiest process over one second (top's second sample), as name:%CPU.
busy_now() { top -b -n 2 -d 1 -o %CPU 2>/dev/null | awk '/^top/{n++} n==2 && $1 ~ /^[0-9]+$/ {print $12 ":" $9; exit}'; }
state_line() { echo "# $(date +%T) locked=$(locked) dpms=$(hyprctl monitors | awk '/dpmsStatus/{print $2}' | paste -sd, -) ws=$(workspace) bat=$(bat) profile=$(profile) governor=$(cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor 2>/dev/null) epp=$(cat /sys/devices/system/cpu/cpu0/cpufreq/energy_performance_preference 2>/dev/null) platform=$(cat /sys/firmware/acpi/platform_profile 2>/dev/null) dma=${DMA_NOW:-free} deep=$(deep_idle) load=$(cut -d" " -f1 /proc/loadavg) busy=$(busy_now)"; }
# Entries into the deep idle states (C6 and deeper: state2 on) summed over all processors, since boot. Two state
# lines with the same number: no processor slept deeper than C1E in between.
deep_idle() { cat /sys/devices/system/cpu/cpu*/cpuidle/state[2-9]/usage 2>/dev/null | awk '{t+=$1} END{printf "%d", t}'; }
# The processors' idle states (stage 94): `dma_hold <µs>` keeps /dev/cpu_dma_latency open with that latency bound
# (PM QoS; the device is writable for the group audio, no root): 100 allows C1E only (C6's exit latency is 170 µs),
# 0 allows no idle state at all (every processor polls: about 50 W). `dma_hold free` lets go. The holder ends by
# itself when this shell is gone, and the kernel drops the bound when the file is closed, so nothing can be left.
dma_hold() {
  [ -z "$DMA_PID" ] || { kill "$DMA_PID" 2>/dev/null; wait "$DMA_PID" 2>/dev/null; DMA_PID=; }
  DMA_NOW=free
  [ "$1" = free ] && return 0
  python3 -c 'import struct,sys,os,time
f=open("/dev/cpu_dma_latency","wb",buffering=0); f.write(struct.pack("i",int(sys.argv[1]))); pp=int(sys.argv[2])
while os.path.exists("/proc/%d"%pp): time.sleep(2)' "$1" $$ &
  DMA_PID=$!; DMA_NOW=$1
  sleep 0.5; kill -0 "$DMA_PID" 2>/dev/null || { DMA_PID=; DMA_NOW=free; return 1; }
}
# Why a run started now would not count; empty when it would.
bad_state() {
  local why=
  case "$(bat)" in *Discharging*) why="on battery";; esac
  [ "$(locked)" = no ] || why="${why:+$why, }screen locked (LockedHint=$(locked))"
  # Inside a series the bench's workspace must stay the active one (somebody at the keyboard moves it).
  [ -z "$DESK" ] || [ "$(workspace)" = "$BENCH_WS" ] || why="${why:+$why, }workspace $(workspace) is active, not $BENCH_WS"
  # Inside a segment of a power-profile block (`plan_profile`) the profile must be the segment's.
  [ -z "$WANT_PROFILE" ] || [ "$(profile)" = "$WANT_PROFILE" ] || why="${why:+$why, }power profile $(profile), not $WANT_PROFILE"
  echo "$why"
}
# The pid listening on $PORT, empty when the port is free.
port_pid() { ss -ltnpH "sport = :$PORT" 2>/dev/null | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2; }
# True when the listener on $PORT is a vite preview of $DIST.
# NOISO=1: the preview sends no COOP/COEP (preview-noiso.config.mjs), so the page is not cross-origin isolated,
# like the deployed site. A preview of the other kind on the port is not ours.
NOISO_CONFIG=$REPO/notes/research/latency/preview-noiso.config.mjs
port_is_ours() {
  local p c; p=$(port_pid); [ -n "$p" ] || return 1
  c=$(tr '\0' ' ' < "/proc/$p/cmdline")
  echo "$c" | grep -q -- "preview --outDir $DIST " || return 1
  if [ -n "$NOISO" ]; then echo "$c" | grep -q -- "--config $NOISO_CONFIG"; else ! echo "$c" | grep -q -- "--config "; fi
}

# ------------------------------------------------------------- the page state

# The default settings (a desktop's) as JSON, from the source of the checkout. One file per settings version
# (`series_init … v13`): a stored record is read by its `version` (src/settings/migrate.ts migrateSettings), and
# one from before 13 has its caret blink read as off whatever it says (ADR 0191), so a build with version 13
# needs a version 13 record for WC_BLINK=on to work. Without a version the old file (made at version 12) is used.
defaults_json() {
  local f=$S93/default-settings${SETTINGS_V:+-v$SETTINGS_V}.json
  if [ -n "$SETTINGS_V" ] && [ -s "$f" ] && [ "$(jq .version "$f")" != "$SETTINGS_V" ]; then rm -f "$f"; fi
  if [ ! -s "$f" ]; then
    mkdir -p "$S93/tmp"
    printf 'import { defaultSettings } from %s;\nconsole.log(JSON.stringify(defaultSettings()));\n' "'$REPO/src/settings/types'" > "$S93/tmp/defaults.ts"
    (cd "$REPO" && node_modules/.bin/esbuild "$S93/tmp/defaults.ts" --bundle --platform=node --format=esm --log-level=error > "$S93/tmp/defaults.mjs" && node "$S93/tmp/defaults.mjs" > "$f") || { rm -f "$f"; echo "cannot make $f" >&2; return 1; }
    if [ -n "$SETTINGS_V" ] && [ "$(jq .version "$f")" != "$SETTINGS_V" ]; then echo "the checkout's settings are version $(jq .version "$f"), not $SETTINGS_V: $f removed" >&2; rm -f "$f"; return 1; fi
  fi
  cat "$f"
}
# The jq filter of a pane state, on top of the quiet page (weather and blink off):
# all-on, all-off, minus-<pane> (that one off), only-<pane> (the other three off).
# WC_BLINK=on keeps the caret's blink; WC_WEATHER=<anything but off> keeps the weather effects (the bench makes
# the sky of rain, heavy, snow, clouds, indoors; on = the fixture's clear sky).
weather_on() { [ -n "$1" ] && [ "$1" != off ]; }
SIDE_PANES="character group comm map"
state_filter() {
  local f=".appearance.cursorBlink=$([ "$WC_BLINK" = on ] && echo true || echo false) | .weather.enabled=$(weather_on "$WC_WEATHER" && echo true || echo false)" p
  for p in $SIDE_PANES; do
    case $1 in
      all-on) ;;
      all-off) f="$f | .panes.$p.on=false";;
      minus-$p) f="$f | .panes.$p.on=false";;
      minus-*) ;;
      only-$p) ;;
      only-*) f="$f | .panes.$p.on=false";;
      *) echo "unknown pane state $1" >&2; return 1;;
    esac
  done
  echo "$f"
}
# The header's `panes` value a pane state must show.
state_panes() {
  local out= p
  for p in $SIDE_PANES; do
    case $1 in all-on|only-$p) out="$out,$p";; all-off|only-*|minus-$p) ;; minus-*) out="$out,$p";; esac
  done
  echo "${out#,}"
}
# WC_PRE for settings changed by a jq filter: the whole record into IndexedDB (`webcockpit` / `settings` / `main`).
pre_script() {
  local rec
  rec=$(defaults_json | jq -c "$1") || return 1
  echo "return new Promise((res, rej) => { const o = indexedDB.open('webcockpit'); o.onerror = () => rej(o.error); o.onsuccess = () => { const db = o.result; const tx = db.transaction('settings', 'readwrite'); tx.objectStore('settings').put($rec, 'main'); tx.oncomplete = () => { db.close(); res('settings stored'); }; tx.onerror = () => rej(tx.error); }; });"
}
# WC_PRE's part for WC_CLOCK=day|night: the saved game clock (localStorage `wc.clock`, src/gmcp/clock.ts) as
# tests/e2e/menubar.spec.ts seedClock makes it: 12 Astron 2973, synced to the minute just now, at 12:00 (day:
# dawn 7, dusk 19, and one real second is one game minute, so a run of a few minutes stays in the day) or
# 23:00 (night). The fake server sends nothing that syncs the clock and the clock never resets, so this holds.
clock_script() {
  local h; case $1 in day) h=12;; night) h=23;; *) return 0;; esac
  echo "{ const nowS = Math.floor(Date.now() / 1000); localStorage.setItem('wc.clock', JSON.stringify({ epoch: nowS - $((2973 * 518400 + 3 * 43200 + 11 * 1440 + h * 60)), precision: 'minute', lastSync: nowS, reason: null })); }"
}
# WC_MACRO=1: `#macro {Ctrl+Escape} {l}` (the name the page gives wtype's Ctrl+F8, see commit-bench.mjs) appended to the stored `default` profile (IndexedDB `webcockpit` / `profiles`,
# src/profiles/store.ts; macros live in the profile's tt++ text, not in the settings record), for the bench's
# WC_KEYS=wtype-macro. A promise, resolved when the record is written; the start page seeded the profile at its load.
macro_promise() {
  echo "new Promise((res, rej) => { const o = indexedDB.open('webcockpit'); o.onerror = () => rej(o.error); o.onsuccess = () => { const db = o.result; const tx = db.transaction('profiles', 'readwrite'); const st = tx.objectStore('profiles'); const g = st.get('default'); g.onsuccess = () => { const r = g.result; if (!r) { tx.abort(); rej(new Error('no default profile yet')); return; } if (!r.text.includes('#macro {Ctrl+Escape} {l}')) { r.text += '\\n#macro {Ctrl+Escape} {l}\\n'; r.modified = Date.now(); st.put(r); } }; tx.oncomplete = () => { db.close(); res('macro stored'); }; tx.onerror = () => rej(tx.error); }; })"
}
# WC_VERIFY: what the page shows of the settings (blink, weather, the panes with a width).
VERIFY_PAGE='return { blink: document.documentElement.dataset.cursorBlink ?? null, weather: document.querySelector(".wc-cockpit")?.hasAttribute("data-weather") ?? null, weatherLayers: document.querySelectorAll(".wc-weather-layer:not([hidden]), .wc-weather-ph:not([hidden])").length, iso: window.crossOriginIsolated, panes: [...document.querySelectorAll(".wc-pane")].filter((p) => p.offsetWidth > 0).map((p) => p.className.replace(/wc-pane-?/g, "").trim()).join(","), trial: window.__wcTrial ? { flags: window.__wcTrial.flags, mapPosts: window.__wcTrial.mapPosts, mapFrames: window.__wcTrial.mapFrames, mapRenderRequests: window.__wcTrial.mapRenderRequests, outFlushes: window.__wcTrial.outFlushes, mapBitmaps: window.__wcTrial.mapBitmaps ?? null, awake: window.__wcTrial.awake ?? null, defer: window.__wcTrial.defer ?? null, wx: window.__wcTrial.wx ?? null, macroRuns: window.__wcTrial.macroRuns ?? null, bal: window.__wcTrial.bal ?? null, balRaf: window.__wcTrial.balRaf ?? null } : null, balClock: document.documentElement.dataset.wcBalloonClock ?? null, asapGaps: document.documentElement.dataset.wcAsapGaps ?? null, mapPx: (() => { try { const c = document.querySelector("canvas.wc-map-canvas"); const x = c.getContext("2d"); if (!x) return null; const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0; const seen = new Set(); for (let i = 0; i < d.length; i += 4 * 97) { if (d[i + 3]) n++; seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); } return { w: c.width, h: c.height, cssW: c.clientWidth, drawn: n, colours: seen.size }; } catch (e) { return String(e).slice(0, 40); } })(), clock: (() => { const c = document.querySelector(".wc-mb-clock"); return c ? { sync: c.dataset.sync ?? null, period: c.dataset.period ?? null } : null; })(), stones: (() => { const st = [...document.querySelectorAll(".wc-cc-stones .wc-cc-st[data-k=stone]")].filter((e) => !e.hidden && e.offsetWidth > 0); return { n: st.length, timed: st.filter((e) => e.dataset.state === "timed").length, ids: st.map((e) => e.dataset.id ?? null), fills: st.map((e) => e.querySelector(".wc-cc-stf")?.style.getPropertyValue("--f") ?? null) }; })(), weatherData: (() => { const c = document.querySelector(".wc-cockpit"); return c ? Object.keys(c.dataset).filter((k) => /weather|sky/i.test(k)) : null; })() }'

# ------------------------------------------------------------------- the runs

# cfg <name>: the bench's client (M) and Firefox prefs (P).
cfg() {
  P='{}'
  case $1 in
    kitty) M=kitty;;
    mudlet) M=mudlet;;
    firefox) M=firefox;;
    chromium) M=chromium;;
    firefox0) M=firefox; P='{"layout.frame_rate":0}';;
    *) echo "unknown config $1" >&2; return 1;;
  esac
}
# True when the client is a page (settings, pane state and WC_VERIFY apply); kitty and mudlet are not.
is_page() { [ "$M" = firefox ] || [ "$M" = chromium ]; }
# plan <label> <config> <pane state | -> <sends> [KEY=VALUE ...]
plan() { PLAN+=("$(printf '%s\t' "$@")"); }
# plan_profile <power profile>: from here on the runs are made in that profile (powerprofilesctl); 20 s to settle.
# The profile the machine had is put back at the end (`cleanup`), like the brightness.
PROFILE_SETTLE=20
plan_profile() { PLAN+=("$(printf '%s\t' "@profile $1" @profile "$1" "$PROFILE_SETTLE")"); }
# plan_dma <µs | free>: from here on the runs are made with that bound on the idle states (`dma_hold`); 5 s to settle.
plan_dma() { PLAN+=("$(printf '%s\t' "@dma $1" @dma "$1" 5)"); }
# Seconds one run takes: start 8, the warm-up, a send every 0.45 s, the end and the pause 8.
run_seconds() { echo $((8 + WARM + $1 * 45 / 100 + 8)); }
# Mudlet's start (its Xwayland, then 9 s) adds 11 s, MMapper's (start, window away, again after the connect) 8 s.
# A switch of the power profile takes its settling time; WC_IDLE=S adds S.
plan_seconds() { local t=0 e f; for e in "${PLAN[@]}"; do IFS=$'\t' read -r -a f <<< "$e"; if [ "${f[1]}" = @profile ] || [ "${f[1]}" = @dma ]; then t=$((t + f[3] + 1)); continue; fi; t=$((t + $(run_seconds "${f[3]}"))); case "$e" in *$'\t'WC_IDLE=*) local idle=${e##*$'\t'WC_IDLE=}; t=$((t + ${idle%%$'\t'*}));; esac; case "$e" in *$'\t'WC_WARM=*) local wm=${e##*$'\t'WC_WARM=}; t=$((t + ${wm%%$'\t'*} - WARM));; esac; [ "${f[1]}" != mudlet ] || t=$((t + 11)); case "$e" in *$'\t'WC_MMAPPER=1$'\t'*) t=$((t + 8));; esac; done; echo "$t"; }

# run <label> <config> <pane state | -> <sends> [KEY=VALUE ...]: one bench run, its output to $OUT.
run() {
  local label=$1 c=$2 st=$3 n=$4; shift 4
  cfg "$c" || return 1
  local name; name=$(echo "$label" | tr ' /' '__')
  local bad; bad=$(bad_state)
  { state_line; echo "## $label"; [ -z "$bad" ] || echo "# INVALID: $bad at the start of the run"; } >> "$OUT"
  local log=$DUMPS/$name.out
  (
    export WC_PREFS="$P" WC_DUMP="$DUMPS/$name.json"
    # WC_BLINK=on: the caret's blink stays on (the page is quiet but for the caret).
    case " $* " in *" WC_BLINK=on "*) export WC_BLINK=on;; esac
    local kv0; for kv0 in "$@"; do case $kv0 in WC_WEATHER=*|WC_CLOCK=*) export "$kv0";; esac; done
    if is_page; then
      export WC_VERIFY="$VERIFY_PAGE"
      if [ "$st" != - ]; then WC_PRE=$(pre_script "$(state_filter "$st")") || exit 1; export WC_PRE; fi
    fi
    for kv in "$@"; do export "$kv"; done
    # WC_TRIAL=flag,flag: the trial build's switches (localStorage 'wc-trial'), set before the page is loaded again.
    # NOISO=1: a page that is not isolated runs the link probe (HTTPS to mume.org every 10 s, src/net/link-probe.ts);
    # the trial build's `no-linkprobe` keeps the bench off the network.
    if is_page && [ -n "$NOISO" ]; then WC_TRIAL="${WC_TRIAL:+$WC_TRIAL,}no-linkprobe"; fi
    if is_page && [ -n "$WC_TRIAL" ]; then export WC_PRE="localStorage.setItem('wc-trial', '$WC_TRIAL'); ${WC_PRE:-return 'trial set'}"; fi
    # WC_MACRO=1: the macro key's binding in the stored profile, written before the rest of WC_PRE runs.
    if is_page && [ -n "$WC_MACRO" ]; then export WC_PRE="return $(macro_promise).then(() => (() => { ${WC_PRE:-return 'macro set'} })());"; fi
    # WC_CLOCK=day|night: the game clock seeded before the page is loaded again (`clock_script`).
    if is_page && [ -n "$(clock_script "$WC_CLOCK")" ]; then export WC_PRE="$(clock_script "$WC_CLOCK") ${WC_PRE:-return 'clock set'}"; fi
    # WC_WARM=S: this run's own warm-up (the rain needs longer to build up).
    timeout 600 node "$BENCH" "$M" "$n" 0 "${WC_WARM:-$WARM}" 2>&1
  ) | sed 's/   log:.*//' > "$log"
  cat "$log" >> "$OUT"
  if is_page && [ "$st" != - ]; then
    local blink=off; case " $* " in *" WC_BLINK=on "*) blink=on;; esac
    grep -q "\"panes\":\"$(state_panes "$st")\",\"blink\":\"$blink\"" "$log" || echo "# INVALID: the page does not show the pane state $st (panes \"$(state_panes "$st")\", blink $blink)" >> "$OUT"
    # The weather: its two layers when it is on, none when off (verify, taken after the warm-up).
    local kv w= ck= stn=
    for kv in "$@"; do case $kv in WC_WEATHER=*) w=${kv#*=};; WC_CLOCK=*) ck=${kv#*=};; WC_STONES=*) stn=${kv#*=};; esac; done
    if weather_on "$w"; then grep -q '"weather":true,"weatherLayers":2' "$log" || echo "# INVALID: the weather is not on (WC_WEATHER=$w wants \"weather\":true,\"weatherLayers\":2)" >> "$OUT"
    else grep -q '"weather":false,"weatherLayers":0' "$log" || echo "# INVALID: the weather is not off" >> "$OUT"; fi
    # NOISO=1: the page must say it is not cross-origin isolated (and isolated without it).
    if [ -n "$NOISO" ]; then grep -q '"iso":false' "$log" || echo "# INVALID: the page is cross-origin isolated (NOISO=1 wants \"iso\":false)" >> "$OUT"
    else ! grep -q '"iso":false' "$log" || echo "# INVALID: the page is not cross-origin isolated" >> "$OUT"; fi
    case $w in rain|heavy|snow|clouds|clear|indoors) grep -q " sky $w" "$log" || echo "# INVALID: the server did not send the sky $w" >> "$OUT";; esac
    case $ck in day|night) grep -q "\"clock\":{\"sync\":\"minute\",\"period\":\"$ck\"}" "$log" || echo "# INVALID: the game clock is not seeded ($ck, to the minute)" >> "$OUT";; esac
    [ -z "$stn" ] || grep -q '"stones":{"n":[4-9],"timed":[4-9]' "$log" || echo "# INVALID: fewer than four stones counting down on the Character card (WC_STONES)" >> "$OUT"
  fi
  # Through MMapper: the header must show it, and its window must have been off the bench's workspace.
  case " $* " in *" WC_MMAPPER=1 "*)
    grep -q "mmapper v[^ ]* on (" "$log" || echo "# INVALID: no MMapper in the run's header" >> "$OUT"
    ! grep -q "window NOT hidden" "$log" || echo "# INVALID: MMapper's window was on the bench's workspace" >> "$OUT"
    grep -q "loaded: FAILED" "$log" && echo "# NOTE: MMapper did not load its map" >> "$OUT";;
  esac
  # Review r6: a run where more than 5 % of the sends got no commit at all (replies handled in a clump) is broken.
  # (WC_START=1, stage 99: a run on the start page has no sends.)
  if [ -s "$DUMPS/$name.json" ] && ! case " $* " in *" WC_START=1 "*) true;; *) false;; esac; then
    local nc; nc=$(node "$(dirname "$BENCH")/nocommit.mjs" "$DUMPS/$name.json" 2>/dev/null)
    if [ -n "$nc" ] && awk -v s="${nc%% *}" 'BEGIN{exit !(s > 0.05)}'; then echo "# INVALID: ${nc#* } sends without a commit (share ${nc%% *}, more than 5 %)" >> "$OUT"; fi
  fi
  bad=$(bad_state); [ -z "$bad" ] || echo "# INVALID: $bad at the end of the run" >> "$OUT"
  [ -z "$DMA_PID" ] || kill -0 "$DMA_PID" 2>/dev/null || echo "# INVALID: the cpu_dma_latency holder died" >> "$OUT"
  state_line | sed 's/^# /# end /' >> "$OUT"
  # A client the bench left behind (a timeout): only processes that hold this series' scratch directory.
  pkill -f -- "$WC_TMP/commit-bench-" 2>/dev/null
  [ "$M" != mudlet ] || pkill -f "[X]wayland :77" 2>/dev/null
  # An MMapper the bench left behind: only one whose private directory is in this series' scratch directory.
  # (Never `flatpak kill org.mume.MMapper`: that would take the owner's own MMapper too.)
  local p; for p in $(grep -lsa "WC_MMAPPER_DIR=$WC_TMP/commit-bench-" /proc/[0-9]*/environ 2>/dev/null | cut -d/ -f3); do kill "$p" 2>/dev/null; done
  rm -rf "$WC_TMP"/commit-bench-*
  sleep 4
}

# ----------------------------------------------------------------- the series

# series_init <block> <dist>: names and directories.
series_init() {
  BLOCK=$1 DIST=$2
  SETTINGS_V=${3#v}   # the settings version of the build (v13 for main since ADR 0191); empty: the old defaults file
  DUMPS=$S93/$BLOCK OUT=$S93/$BLOCK.txt
  export WC_TMP=$S93/tmp CHROMIUM=${CHROMIUM:-/usr/bin/chromium} WC_URL=http://localhost:$PORT/
  # Mudlet (README §5): its unpacked release build, in an Xwayland of its own; keys through XTEST, the window made to fill the root.
  local L=$HOME/.cache/webcockpit-latency
  export MUDLET=${MUDLET:-$L/mudlet-5.1.2/AppRun} WC_XKEYS=${WC_XKEYS:-$L/xkeys} WC_XFIT=${WC_XFIT:-$L/xfit} WC_XGEOM=${WC_XGEOM:-3440x2080}
}
# True when a planned run has the given config (field 2) or KEY=VALUE.
plan_has() { local e; for e in "${PLAN[@]}"; do case "$e" in *$'\t'"$1"$'\t'*) return 0;; esac; done; return 1; }

cleanup() {
  trap - EXIT INT TERM
  [ -z "$PREVIEW_PID" ] || kill "$PREVIEW_PID" 2>/dev/null
  [ -z "$INHIBIT_PID" ] || kill "$INHIBIT_PID" 2>/dev/null
  [ -z "$DMA_PID" ] || kill "$DMA_PID" 2>/dev/null
  pkill -f -- "$WC_TMP/commit-bench-" 2>/dev/null
  if [ -n "$DESK" ]; then
    if [ -s "$BRIGHT_FILE" ] && brightnessctl set "$(cat "$BRIGHT_FILE")" >/dev/null 2>&1; then rm -f "$BRIGHT_FILE"; else echo "brightness NOT restored; the value is in $BRIGHT_FILE" >&2; fi
    [ -z "$WS_SAVED" ] || hyprctl dispatch "hl.dsp.focus({ workspace = $WS_SAVED })" >/dev/null
  fi
  if [ -n "$PROFILES" ]; then
    WANT_PROFILE=
    if [ -s "$PROFILE_FILE" ] && powerprofilesctl set "$(cat "$PROFILE_FILE")" && [ "$(profile)" = "$(cat "$PROFILE_FILE")" ]; then rm -f "$PROFILE_FILE"; else echo "power profile NOT restored; the value is in $PROFILE_FILE" >&2; fi
  fi
}

series_run() {
  local total; total=$(plan_seconds)
  echo "$BLOCK: ${#PLAN[@]} runs, about $((total / 60)) min ($(date +%T) -> $(date -d "+$total seconds" +%T)); results $OUT, dumps $DUMPS/"
  if [ -n "$DRY" ]; then
    local e f
    for e in "${PLAN[@]}"; do IFS=$'\t' read -r -a f <<< "$e"; if [ "${f[1]}" = @profile ]; then echo "  -- power profile ${f[2]}, ${f[3]} s to settle"; continue; fi; if [ "${f[1]}" = @dma ]; then echo "  -- idle states: cpu_dma_latency ${f[2]}"; continue; fi; cfg "${f[1]}"; printf '  %-34s %-8s prefs %-24s panes %-22s sends %s  %s\n' "${f[0]}" "$M" "$P" "$([ "${f[2]}" = - ] || ! is_page && echo - || echo "\"$(state_panes "${f[2]}")\"")" "${f[3]}" "${f[*]:4}"; done
    return 0
  fi
  # Preconditions: mains, unlocked, the port free or already our preview, the build and the tools there.
  local bad; bad=$(bad_state)
  [ -z "$bad" ] || { echo "ABORT: $bad. The series needs mains power and an unlocked session." >&2; exit 1; }
  # NO_PAGES=1 (stage 103, M70: terminals only): no build, no preview, no settings defaults.
  [ -n "$NO_PAGES" ] || [ -f "$DIST/index.html" ] || { echo "ABORT: no build in $DIST (npx vite build --outDir $DIST)" >&2; exit 1; }
  for t in jq brightnessctl hyprctl systemd-inhibit ss shuf; do command -v $t >/dev/null || { echo "ABORT: $t is missing" >&2; exit 1; }; done
  if plan_has @profile; then
    command -v powerprofilesctl >/dev/null || { echo "ABORT: powerprofilesctl is missing" >&2; exit 1; }
    for e in "${PLAN[@]}"; do IFS=$'\t' read -r -a f <<< "$e"; [ "${f[1]}" != @profile ] || powerprofilesctl list | grep -q "^[* ] *${f[2]}:" || { echo "ABORT: no power profile ${f[2]}" >&2; exit 1; }; done
  fi
  if plan_has mudlet; then
    for t in "$MUDLET" "$WC_XKEYS" "$WC_XFIT"; do [ -x "$t" ] || { echo "ABORT: $t is missing (Mudlet's build and the X helpers, README §5)" >&2; exit 1; }; done
    command -v Xwayland >/dev/null || { echo "ABORT: Xwayland is missing" >&2; exit 1; }
  fi
  if plan_has WC_MMAPPER=1; then
    flatpak info org.mume.MMapper >/dev/null 2>&1 || { echo "ABORT: the flatpak org.mume.MMapper is missing" >&2; exit 1; }
    [ -z "$(ss -ltnH 'sport = :4703')" ] || { echo "ABORT: port 4703 (the bench's MMapper) is taken" >&2; exit 1; }
  fi
  if [ -z "$NO_PAGES" ] && [ -n "$(port_pid)" ] && ! port_is_ours; then echo "ABORT: port $PORT is taken by pid $(port_pid), not a vite preview of $DIST" >&2; exit 1; fi
  mkdir -p "$DUMPS" "$WC_TMP"
  [ -n "$NO_PAGES" ] || defaults_json > /dev/null || exit 1
  trap cleanup EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
  systemd-inhibit --what=idle:sleep --who="wcbench-$BLOCK" --why="measurements" sleep $((total + 600)) >/dev/null 2>&1 &
  INHIBIT_PID=$!
  if [ -z "$NO_PAGES" ] && [ -z "$(port_pid)" ]; then
    (cd "$REPO" && exec node node_modules/vite/bin/vite.js preview --outDir "$DIST" --port $PORT --strictPort ${NOISO:+--config "$NOISO_CONFIG"}) > "$S93/preview-$BLOCK.log" 2>&1 &
    PREVIEW_PID=$!
    for _ in $(seq 50); do [ -n "$(port_pid)" ] && break; sleep 0.2; done
    port_is_ours || { echo "ABORT: the preview did not come up on $PORT ($S93/preview-$BLOCK.log)" >&2; exit 1; }
  fi
  if [ -n "$HEADLESS" ]; then
    # Smoke only: headless browsers, the desk and the profile untouched.
    export MOZ_HEADLESS=1 WC_CHROMIUM_ARGS="${WC_CHROMIUM_ARGS:+$WC_CHROMIUM_ARGS }--headless=new"
    plan_has @profile && { echo "ABORT: HEADLESS=1 does not switch power profiles" >&2; exit 1; }
  else
  # The desk: brightness 10 and workspace 9, both put back at the end. A brightness file left by a run that died keeps its value.
  DESK=1
  [ -s "$BRIGHT_FILE" ] || brightnessctl g > "$BRIGHT_FILE"
  brightnessctl set $BRIGHT >/dev/null 2>&1
  WS_SAVED=$(workspace)
  hyprctl dispatch "hl.dsp.focus({ workspace = $BENCH_WS })" >/dev/null
  # The power profile, when the block switches it: saved like the brightness (a file left by a run that died keeps its value).
  if plan_has @profile; then PROFILES=1; [ -s "$PROFILE_FILE" ] || profile > "$PROFILE_FILE"; fi
  fi
  echo "# $BLOCK start $(date)${HEADLESS:+  HEADLESS (smoke, no figures)}  $(firefox --version) / $(chromium --version) / $(kitty --version | cut -c1-12) / build $DIST ($(cd "$REPO" && git rev-parse --short HEAD)) / warm $WARM s${SERIES_NOTE:+ / $SERIES_NOTE}" > "$OUT"
  local e f i=0
  for e in "${PLAN[@]}"; do
    IFS=$'\t' read -r -a f <<< "$e"
    i=$((i + 1)); echo "$(date +%T) $i/${#PLAN[@]} ${f[0]}"
    if [ "${f[1]}" = @profile ]; then
      WANT_PROFILE=${f[2]}
      powerprofilesctl set "$WANT_PROFILE" || echo "# power profile $WANT_PROFILE NOT set" >> "$OUT"
      sleep "${f[3]}"
      { state_line; echo "# power profile $WANT_PROFILE from here"; } >> "$OUT"
      continue
    fi
    if [ "${f[1]}" = @dma ]; then
      dma_hold "${f[2]}" || echo "# cpu_dma_latency ${f[2]} NOT held" >> "$OUT"
      sleep "${f[3]}"
      { state_line; echo "# idle states: cpu_dma_latency $DMA_NOW from here"; } >> "$OUT"
      continue
    fi
    run "${f[@]}"
  done
  { state_line; echo "# $BLOCK end $(date)"; } >> "$OUT"
}
