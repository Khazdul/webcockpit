#!/bin/bash
# Stage 102, M69: the public report's figures measured again on the final product (the owner, 2026-12-10: the report
# holds measurements of the final product only). One sitting, one build: a plain production build of `main`
# (~/.cache/webcockpit-latency/s102c/dist-main, its commit in dist-main.commit beside it), no bench hooks, no trial
# switch, the sky free. It replaces M41 (series-97-m41.sh: a bench build, the sky pinned by a bench-only flag, Chromium
# on a weather path that is gone), M42 and M54's rows, and the movers' figures of stages 99-101.
#
# The ruler is the project's: server socket write -> the client's Wayland commit that carries the text (rule W for
# Firefox, S3 for Chromium, the first commit for the terminals: m69-numbers.mjs), headed windows on workspace 9, the
# system's Firefox and Chromium with fresh profiles, `vite preview` on port 5523. A plain build is driven as M67/M68
# drove it (series-102-release.sh): the settings record put in IndexedDB before the page loads again, the page's
# WebSocket pointed at the bench's server before Enter MUME, the verifies read from the DOM.
#
# CHART PART: 8 blocks, one power profile a block, ABBA twice by profile:  p b b p | p b b p
# Every cell once a block, shuffled within the block (the order is kept in s102c/series-m69.plan), so four runs a
# cell and profile. Label `<block> r<round> <config> <what>.<scene>`; scene u = text on its own (a look reply with
# Char.Vitals every 0.3-0.6 s), c = the reply 45 +- 15 ms after a typed `l` + Enter (wtype through the compositor;
# XTEST for Mudlet): WC_LOOP=1 WC_DELAY=45 WC_JITTER=15 WC_KEYS=wtype.
#   pages     firefox0 (layout.frame_rate 0: instant paint), firefox (as installed), chromium, each with
#     off     the weather off (the clock seeded to day); 80 sends as M41
#     day     the default page: weather on, the game clock seeded to 12:00 (the page's own saved clock,
#             localStorage wc.clock, as M67), the fixture's clear sky; the sky lives (nothing pins it); 200 sends
#     night   the same with the clock seeded to 23:00: the page's almanac gives a night sky; 200 sends
#     cloudy  the server's weather is clouds ('~' in every Char.Vitals it sends), the clock seeded to day; 200 sends
#   terminals, every block (M41's rows, no GMCP): kitty/direct (tt++ straight to the server), kitty/mmapper (tt++
#     through MMapper), mudlet/mmapper (Mudlet 5.1.2 through MMapper, its own rootful Xwayland); 80 sends
#   terminals, blocks 1 3 6 8 only (two rounds a profile; M42's and M54's rows, GMCP to MMapper as MUME sends it):
#     kitty/mmapper-gmcp (bare tt++, the loaded rows' reference), kitty/loaded (tt++ with loaded/tt/loaded.tin),
#     mudlet/loaded (loaded/mudlet/loaded.xml), kitty/cockpit (the owner's MUME Cockpit from the copy under
#     s98/cockpit, as series-98-m42.sh), kitty/powwow and kitty/powwow-loaded (s99/powwow, as series-99-m54.sh)
# MOVERS PART: balanced only, after the chart part.
#   blocks 9-12: {firefox0, firefox, chromium}/timers.u  M67's cell C state: the Timers pane with the Pulse signal,
#                  one timer pulsing through the run (the 60 s buff `second wind`, its start line given to the page's
#                  own socket 2.5 s after it opened), four stones counting down, a group-mate's vitals 3 times a
#                  second, the weather off, 80 sends
#                {firefox0, firefox, chromium}/stats.u   the Statistics pane shown, a kill from the server 530 ms
#                  before every reply (WC_KILLS, as series-100-m55b.sh), the weather off, 80 sends
#                firefox against firefoxu (gfx.vsync.compositor.unobserve-count 0) on tipday.u and tipnight.u (the
#                  default page under a living day / night, text on its own, 200 sends): ABBA by arm inside each
#                  block and for each sky over the blocks; four runs a side and sky
#   block 13:    the start page at rest, 45 s, package watts: firefox0 against firefox, three a side (f0 f f f0 f0 f).
#                  The start sky is the page's own (no query, no freeze): what a visitor has at that time of day.
# Before every run: mains, unlocked, workspace 9, the block's profile (else STOP: the series ends), then the
# foreign-load guard (guard-m61.sh). Before every block: the profile is balanced (the lib sets the block's and puts
# balanced back), Hyprland's idle CPU on workspace 9 (STOP over 3 %). /home/ole/MUME is checked unchanged after each
# block (it is only read: Cockpit's wrapper copies it).
#
#   DRY=1 notes/research/latency/series-102-m69.sh       the plan and the time, nothing run
#   SMOKE=1 notes/research/latency/series-102-m69.sh     every distinct cell once, 8 sends, headed: checks only
#   notes/research/latency/series-102-m69.sh             the series (log: s102c/series-m69.log)
#   BLOCKS="6 7 8 9 10 11 12 13" ...                     only these blocks of the plan (after a STOP)
#   SKIES="off day night" ...                            (with REPLAN=1) leave a sky out for every browser
# Reduce: node notes/research/latency/m69-numbers.mjs --json notes/research/latency/review/m69-numbers.json
#           --facts notes/research/latency/page/m69-facts.json   (run at the end -> s102c/series-m69-reduced.txt)
cd "$(dirname "$0")/../../.." || exit 1
SELF=notes/research/latency/series-102-m69.sh
S=${S102C:-$HOME/.cache/webcockpit-latency/s102c}
N_OFF=${N_OFF:-80} N_SKY=${N_SKY:-200} N_TERM=${N_TERM:-80} N_MOVE=${N_MOVE:-80} START_IDLE=${START_IDLE:-45}
# Sky pictures (the verify's mean colour of the visible back canvas, 0-255): a night's blue minus red is under
# NIGHT_MAX (nights 19-30, a clear day 58, a cloudy day 47-49), a day's luma is over DAY_MIN (73-75), a cloudy day's
# blue minus red under CLOUD_MAX. M69 itself ran with a luma rule for the night (under 62), which a 200-send Chromium
# night outgrows (52 -> 66-72 as the moon crosses): m69-numbers.mjs waives that remark by the colour rule.
NIGHT_MAX=${NIGHT_MAX:-40} DAY_MIN=${DAY_MIN:-62} CLOUD_MAX=${CLOUD_MAX:-54}

# ------------------------------------------------------------------ one block
if [ -n "$W69_BLOCK" ]; then
  S93=$S
  . notes/research/latency/series-93-lib.sh
  PORT=${W69_PORT:-5523}
  [ "$PORT" != 5173 ] || exit 1
  series_init "$W69_BLOCK" "$S/dist-main" v13
  LOADED=$REPO/notes/research/latency/loaded
  export WC_LOADED_DIR=$S   # the loaded Mudlet profile's logs (read from the environment)
  # The loaded tt++ profile's log directory is written into the profile by gen-profiles.mjs (s98, as in M42).
  TT_LOGS=$(sed -n 's|^#var {wc_dir} {\(.*\)}$|\1|p' "$LOADED/tt/loaded.tin")
  [ -n "$TT_LOGS" ] || { echo "ABORT: no log directory in $LOADED/tt/loaded.tin" >&2; exit 1; }
  COCKPIT_DIR=${COCKPIT_DIR:-$HOME/.cache/webcockpit-latency/s98/cockpit}; export COCKPIT_DIR
  COCKPIT_HOME=$COCKPIT_DIR/home
  POWWOW=${WC_POWWOW:-$HOME/.cache/webcockpit-latency/s99/powwow/inst/bin/powwow}; export WC_POWWOW=$POWWOW
  PW_PROFILE=$LOADED/powwow/loaded.pow
  PW_LOGS=$(sed -n 's|^#write >("powwow loaded start";"\(.*\)/powwow-loaded.log")$|\1|p' "$PW_PROFILE")
  case " $W69_RUNS " in *powwow*)
    [ -x "$POWWOW" ] || { echo "ABORT: no powwow at $POWWOW" >&2; exit 1; }
    [ -n "$PW_LOGS" ] && [ -d "$PW_LOGS" ] || { echo "ABORT: the loaded powwow profile's log directory (${PW_LOGS:-none}) is missing" >&2; exit 1; };;
  esac
  SERIES_NOTE="M69 / dist-main = $(cat "$S/dist-main.commit" 2>/dev/null) / settings v13 (the build's own defaults) / profile ${W69_PROFILE:?} / MMapper $(flatpak info org.mume.MMapper 2>/dev/null | awk '/Version:/{print $2}') / Mudlet 5.1.2 / tt++ $(tt++ -h 2>&1 | grep -o 'TinTin++ [0-9.]*' | head -1) / Cockpit $(cat /home/ole/MUME/VERSION 2>/dev/null) / powwow $("$POWWOW" --version 2>&1 | head -1 | grep -o '[0-9][0-9.]*[^ ]*' | head -1) / the machine must be at rest"
  # The defaults file is made from this checkout's source (main's) when it is not there.
  defaults_json > /dev/null || exit 1
  [ "$(jq -c '[.version, .appearance.cursorBlink, .weather.enabled]' "$S/default-settings-v13.json" 2>/dev/null)" = "[13,false,true]" ] || { echo "ABORT: $S/default-settings-v13.json is not the version 13 defaults (blink off, weather on)" >&2; exit 1; }

  # Pane states: def = the build's defaults untouched (but the weather's switch, which WC_WEATHER=off turns off);
  # tmp = + the Timers pane, the Pulse signal, ending soon at 60 s, the Buffs group on (series-102-release.sh cell C);
  # stats = + the Statistics pane in a second track of the right dock (series-100-m55b.sh).
  eval "$(declare -f state_filter | sed '1s/state_filter/lib_state_filter/')"
  eval "$(declare -f state_panes | sed '1s/state_panes/lib_state_panes/')"
  STATS_W=${STATS_W:-46}
  state_filter() {
    case $1 in
      def) lib_state_filter all-on;;
      tmp) echo "$(lib_state_filter all-on) | .panes.timers.on=true | .timers.signal=\"pulse\" | .timers.warnAt=60 | .timers.groups.buff.enabled=true";;
      stats) echo "$(lib_state_filter all-on) | .panes.statistics.on=true | .layout.floating |= map(select(.id != \"statistics\")) | .layout.docks.right.tracks += [{\"size\":$STATS_W,\"items\":[{\"id\":\"statistics\",\"desired\":24}]}]";;
      *) lib_state_filter "$1";;
    esac
  }
  state_panes() { case $1 in def) lib_state_panes all-on;; tmp) echo "character,timers,group,comm,map";; stats) echo "character,group,comm,map,statistics";; *) lib_state_panes "$1";; esac; }
  # A default cell's stored record must be the build's defaults, byte for byte.
  [ "$(defaults_json | jq -cS .)" = "$(defaults_json | jq -cS "$(WC_BLINK= WC_WEATHER=on state_filter def)")" ] || { echo "ABORT: the default cell's record is not the build's defaults" >&2; exit 1; }
  for st in tmp stats; do defaults_json | jq -e "$(WC_BLINK= WC_WEATHER=off state_filter $st)" > /dev/null || { echo "ABORT: the $st state's filter fails on the build's defaults" >&2; exit 1; }; done

  # firefoxu: Firefox as installed with the report's second setting.
  eval "$(declare -f cfg | sed '1s/cfg/lib_cfg/')"
  cfg() { case $1 in firefoxu) M=firefox; P='{"gfx.vsync.compositor.unobserve-count":0}';; *) lib_cfg "$1";; esac; }

  # The verify, on top of the lib's (all read from the DOM of a plain build):
  #   w69.wx     which weather canvases show (the page's pair or the placeholders)
  #   w69.sky    the picture of the visible back and front weather canvas, drawn small into a 2D canvas: mean r, g, b,
  #              alpha and luma (how a night or a cloudy sky is told from a day without the engine's counters)
  #   w69.pulsing / pulse / fills / tmRows   the pulsing timer and the group bars (timers cells)
  #   w69.st     the Statistics pane: kills counted, rows, its animations (stats cells)
  #   w69.quiet  the quiet page's counters (window.__wcQuiet, shipped), w69.page the start page or the cockpit,
  #   w69.trialLS  localStorage 'wc-trial' (must be null), w69.t100 a trial object (must be null)
  VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); const an = document.getAnimations(); const st = (l) => l.reduce((o, a) => ((o[a.playState] = (o[a.playState] ?? 0) + 1), o), {}); const n = (q) => document.querySelectorAll(q).length; const px = (sel) => { try { const c = document.querySelector(sel); if (!c || !c.width) return null; const k = document.createElement('canvas'); k.width = 32; k.height = 18; const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 32, 18); const d = x.getImageData(0, 0, 32, 18).data; let r = 0, g = 0, b = 0, a = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; a += d[i + 3]; } const m = d.length / 4; return { r: Math.round(r / m), g: Math.round(g / m), b: Math.round(b / m), a: Math.round(a / m), luma: Math.round((0.2126 * r + 0.7152 * g + 0.0722 * b) / m) }; } catch (e) { return String(e).slice(0, 60); } }; const sr = document.querySelector('.wc-st'); const stats = sr ? (() => { const mine = an.filter((a) => sr.contains(a.effect?.target ?? null)); return { state: sr.dataset.state ?? null, count: sr.querySelector('.wc-st-count')?.textContent ?? null, rows: sr.querySelectorAll('.wc-st-row:not(.wc-st-probe)').length, mob: sr.querySelector('.wc-st-mob')?.textContent ?? null, shown: sr.getBoundingClientRect().width > 0, anims: st(mine), play: mine.map((a) => a.playState[0] + (a.currentTime === null ? '-' : Math.round(Number(a.currentTime)))).join(',') }; })() : null; return { ...base, w69: { wx: { page: n('.wc-weather-layer:not([hidden])'), ph: n('.wc-weather-ph:not([hidden])'), phAll: n('.wc-weather-ph') }, sky: { back: px('.wc-weather-back:not([hidden])') ?? px('.wc-weather-ph-back:not([hidden])'), front: px('.wc-weather-front:not([hidden])') ?? px('.wc-weather-ph-front:not([hidden])') }, pulsing: n('.is-pulse'), pulse: st(an.filter((a) => (a.animationName || '').startsWith('wc-tm-pulse'))), fills: st(an.filter((a) => a.transitionProperty === 'transform' && a.effect?.target?.classList?.contains('wc-gp-fill'))), anims: an.length, tmRows: n('.wc-tm-chip, .wc-tm-rc'), pulseLine: window.__w69Pulse ? Math.round((Date.now() - window.__w69Pulse) / 1000) : null, st: stats, quiet: window.__wcQuiet ? { steps: window.__wcQuiet.steps(), adopts: window.__wcQuiet.adopts(), stepped: window.__wcQuiet.stepped() } : null, quietClock: document.documentElement.dataset.wcQuietClock ?? null, skyClock: document.documentElement.dataset.skyClock ?? document.querySelector('[data-sky-clock]')?.dataset.skyClock ?? null, page: document.querySelector('.wc-cockpit') ? 'cockpit' : document.querySelector('.wc-start') ? 'start' : '?', query: location.search, t100: window.__wcTrial100 ? 'PRESENT' : null, trialLS: localStorage.getItem('wc-trial'), at: Math.round(performance.now()) } };"
  # The timers cells' pulsing timer: the start line of `second wind` (60 s, src/timers/data/affects.ts) as a message
  # on the page's own socket, 2.5 s after it opened (series-102-release.sh).
  PULSE_SETUP='const B = window.WebSocket; window.WebSocket = class extends B { constructor(u, p) { super(u, p); this.addEventListener("open", () => setTimeout(() => { const b = new TextEncoder().encode("\r\nYou feel a surge of energy as you gain a second wind.\r\n"); this.dispatchEvent(new MessageEvent("message", { data: b.buffer })); window.__w69Pulse = Date.now(); }, 2500)); } }; return "pulse line armed";'
  GUARD=$REPO/notes/research/latency/guard-m61.sh
  eval "$(declare -f run | sed '1s/run/lib_run/')"
  stop() { echo "# STOP: $*" >> "$OUT"; echo "STOP: $*" >&2; exit 1; }
  inv() { echo "# INVALID: $*" >> "$OUT"; }
  stats_ok() { # <stats file>: the last line's hits and gmcp counters are above zero
    local l; l=$(tail -1 "$1" 2>/dev/null)
    [ -n "$l" ] && awk -v l="$l" 'BEGIN { n = split(l, f, " "); for (i = 1; i < n; i++) v[f[i]] = f[i + 1]; exit !(v["hits"] > 0 && v["gmcp"] > 0) }'
  }
  run() {
    local label=$1 c=$2 st=$3 n=$4 kvs=" ${*:5} " bad g rc log name w= what
    name=$(echo "$label" | tr ' /' '__'); log=$DUMPS/$name.out
    what=${label##* }; what=${what%.*}
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, before $label"
    g=$("$GUARD" $$ $W69_ROOT 2>&1); rc=$?
    echo "$g" | sed 's/^/# guard /' >> "$OUT"
    [ $rc -eq 0 ] || stop "foreign load before $label"
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, before $label"
    [ "$what" != timers ] || export WC_STONES=1 WC_SETUP="$PULSE_SETUP"
    case $kvs in *" WC_TT_CONFIG="*|*" WC_MUDLET_XML="*) rm -f "$TT_LOGS"/tt-loaded-stats.log "$S"/mudlet-loaded-stats.log;; esac
    case $kvs in *" WC_POWWOW_CONFIG="*) rm -f "$PW_LOGS"/powwow-loaded*.log;; esac
    # Firefox: the pref lines of the bench's user.js beside the dump (series-99-m52.sh's watcher).
    case $c in firefox*)
      ( for _ in $(seq 160); do
          f=$(ls "$WC_TMP"/commit-bench-*/profile/user.js 2>/dev/null | head -1)
          if [ -n "$f" ]; then { echo "user.js $f"; grep -E 'unobserve|frame_rate' "$f" || echo "(neither pref)"; } > "$DUMPS/$name.prefs"; exit 0; fi
          sleep 0.25
        done; echo "user.js not seen" > "$DUMPS/$name.prefs" ) &
      w=$!;;
    esac
    lib_run "$@"
    unset WC_STONES WC_SETUP
    [ -z "$w" ] || wait "$w" 2> /dev/null
    [ -s "${log%.out}.json" ] || inv "no dump (the bench failed; see $log)"
    local both; both() { [ "$(grep -c -- "$1" "$log")" -ge 1 ] && [ "$(grep -o -- "$1" "$log" | wc -l)" -ge 2 ]; }
    local dj=${log%.out}.json
    case $c in
      firefox0) grep -q 'layout.frame_rate", *0' "$DUMPS/$name.prefs" && ! grep -q unobserve "$DUMPS/$name.prefs" || inv "the profile's prefs are not layout.frame_rate 0 alone ($(tail -n +2 "$DUMPS/$name.prefs" | paste -sd' '))";;
      firefoxu) grep -q 'unobserve-count", *0' "$DUMPS/$name.prefs" && ! grep -q frame_rate "$DUMPS/$name.prefs" || inv "the profile's prefs are not unobserve-count 0 alone ($(tail -n +2 "$DUMPS/$name.prefs" | paste -sd' '))";;
      firefox) grep -q '(neither pref)' "$DUMPS/$name.prefs" || inv "the profile has a frame pref ($(tail -n +2 "$DUMPS/$name.prefs" | paste -sd' '))";;
    esac
    case $c in firefox*|chromium)
      both '"trialLS":null' || inv "a trial switch is set, or a verify is missing"
      both '"t100":null' || inv "a trial object in the page, or a verify is missing"
      ! grep -q '"trial":{' "$log" || inv "window.__wcTrial exists: not a plain build"
      case $what in
        start) both '"page":"start"' || inv "the page is not the start page at both verifies";;
        *) both '"page":"cockpit"' || inv "the page is not the cockpit at both verifies";;
      esac
      case $what in day|night|cloudy|tipday|tipnight)
        both '"phAll":2' || inv "no weather placeholders: not a build with the page path"
        [ "$c" != chromium ] || both '"wx":{"page":0,"ph":2,' || inv "Chromium is not on the placeholders at both verifies"
        local per=day lum; case $what in night|tipnight) per=night;; esac
        both "\"clock\":{\"sync\":\"minute\",\"period\":\"$per\"}" || inv "the game clock is not $per (to the minute) at both verifies"
        # The sky's picture at both verifies: dark for a night, light for a day.
        lum=$(jq -r '[.verify.w69.sky.back.luma, .verifyEnd.w69.sky.back.luma] | map(tostring) | join(" ")' "$dj" 2> /dev/null)
        case $what in
          night|tipnight) # by colour, not luma: a living night grows lighter as its moon crosses (M69: Firefox 31 -> 48, Chromium 52 -> 72)
            lum=$(jq -r '[.verify.w69.sky.back, .verifyEnd.w69.sky.back] | map((.b - .r) | tostring) | join(" ")' "$dj" 2> /dev/null)
            echo "$lum" | awk -v m="$NIGHT_MAX" '{ exit !($1 ~ /^[0-9]+$/ && $2 ~ /^[0-9]+$/ && $1 < m && $2 < m) }' || inv "the sky's picture is not a night's at both verifies (back canvas blue minus red ${lum:-?}, wanted under $NIGHT_MAX)";;
          day|tipday) echo "$lum" | awk -v m="$DAY_MIN" '{ exit !($1 ~ /^[0-9]+$/ && $2 ~ /^[0-9]+$/ && $1 > m && $2 > m) }' || inv "the sky's picture is not a day's at both verifies (back canvas luma ${lum:-?}, wanted over $DAY_MIN)";;
          cloudy) # greyer than the clear day (blue minus red: 58 clear, 48-49 after the warm-up under clouds, the smoke). A NOTE, not INVALID: the margin is thin.
            lum=$(jq -r '[.verify.w69.sky.back, .verifyEnd.w69.sky.back] | map((.b - .r) | tostring) | join(" ")' "$dj" 2> /dev/null)
            echo "$lum" | awk -v m="$CLOUD_MAX" '{ exit !($1 ~ /^[0-9]+$/ && $2 ~ /^[0-9]+$/ && $1 < m && $2 < m) }' || echo "# NOTE: the sky's picture is not clearly a cloudy one at both verifies (back canvas blue minus red ${lum:-?}, wanted under $CLOUD_MAX)" >> "$OUT";;
        esac;;
      esac
      case $what in
        timers) both '"pulsing":[1-9]' || inv "no timer pulsing at both verifies (timers cell)";;
        stats) [ "$(jq -r '(.verifyEnd.w69.st.count // "0") | tostring | gsub("[^0-9]"; "") | if . == "" then 0 else tonumber end' "$dj" 2> /dev/null)" -ge "$n" ] 2> /dev/null || inv "the Statistics pane counted fewer kills than the sends ($(jq -c '.verifyEnd.w69.st' "$dj" 2> /dev/null))"
          grep -q " kills " "$log" || inv "no kills in the run's header";;
      esac;;
    esac
    # The loaded clients' own checks (series-98-m42.sh, series-99-m54.sh).
    case $kvs in
      *" WC_TT_CONFIG="*) grep -q " tt-config " "$log" || inv "the loaded tt++ profile is not in the header"
        stats_ok "$TT_LOGS/tt-loaded-stats.log" || inv "the loaded tt++ profile fired no trigger or got no GMCP ($TT_LOGS/tt-loaded-stats.log)";;
      *" WC_MUDLET_XML="*) grep -q " mudlet-xml " "$log" || inv "the loaded Mudlet profile is not in the header"
        stats_ok "$S/mudlet-loaded-stats.log" || inv "the loaded Mudlet profile fired no trigger or got no GMCP ($S/mudlet-loaded-stats.log)";;
      *" WC_KITTY_CMD="*) grep -q " kitty-cmd cockpit-bench.sh" "$log" || inv "Cockpit is not in the header"
        local rl; rl=$(ls -t "$COCKPIT_HOME"/MUME/data/runs/*/*.log 2>/dev/null | head -1)
        [ -n "$rl" ] && [ "$(wc -l < "$rl")" -ge "$n" ] || inv "Cockpit's run log is missing or short (${rl:-none})"
        [ -z "$rl" ] || cp "$rl" "$DUMPS/$name.cockpit-run.log"
        HOME=$COCKPIT_HOME TMUX_TMPDIR=$COCKPIT_DIR/tmux tmux kill-server 2>/dev/null
        local p left=; for p in $(grep -lzxF "WC_COCKPIT_RUN=$COCKPIT_HOME" /proc/[0-9]*/environ 2>/dev/null | cut -d/ -f3); do kill "$p" 2>/dev/null; left="$left $p"; done
        [ -z "$left" ] || echo "# NOTE: Cockpit processes left after the run, killed:$left" >> "$OUT";;
    esac
    case $kvs in *" WC_CLIENT=powwow "*)
      grep -q " client powwow" "$log" || inv "powwow is not in the header"
      case $kvs in
        *" WC_POWWOW_CONFIG="*)
          grep -q " powwow-config loaded.pow" "$log" || inv "the loaded powwow profile is not in the header"
          local l; l=$(tail -1 "$PW_LOGS/powwow-loaded-stats.log" 2>/dev/null)
          awk -v l="$l" 'BEGIN { n = split(l, f, " "); for (i = 1; i < n; i++) v[f[i]] = f[i + 1]; exit !(v["hits"] > 0 && v["ticks"] > 0) }' \
            || inv "the loaded powwow profile fired no trigger or its clock did not run ($PW_LOGS/powwow-loaded-stats.log: ${l:-empty})"
          local nl ns; nl=$(wc -l < "$PW_LOGS/powwow-loaded.log" 2>/dev/null || echo 0); ns=$(wc -l < "$PW_LOGS/powwow-loaded-state.log" 2>/dev/null || echo 0)
          [ "$nl" -ge $((n * 10)) ] && [ "$ns" -ge "$n" ] || inv "the loaded powwow profile's logs are short (lines $nl, state $ns for $n sends)"
          local f; for f in "$PW_LOGS"/powwow-loaded*.log; do cp "$f" "$DUMPS/$name.$(basename "$f")"; done;;
      esac
      local p left=; for p in $(grep -lsa "XDG_CONFIG_HOME=$WC_TMP/commit-bench-" /proc/[0-9]*/environ 2>/dev/null | cut -d/ -f3); do kill "$p" 2>/dev/null && left="$left $p"; done
      [ -z "$left" ] || echo "# NOTE: powwow processes left after the run, killed:$left" >> "$OUT";;
    esac
    case "$c" in mudlet) grep -q '\[0, 214, 1712, 811\]' "$log" || echo "# NOTE: Mudlet's text area is not [0, 214, 1712, 811] (its window did not fill the Xwayland?)" >> "$OUT";; esac
    # A command that never reached the server ends the loop early.
    [ "$what" = start ] || grep -qE "^[a-z]+ sends $n " "$log" || inv "fewer than $n sends ($(grep -oE '^[a-z]+ sends [0-9]+' "$log" | head -1); $(grep -m1 '^loop:' "$log"))"
    case $kvs in *" WC_GMCP_TCP=1 "*) grep -q " gmcp-tcp on " "$log" || inv "GMCP to MMapper was not on";; esac
    bad=$(bad_state); [ -z "$bad" ] || stop "$bad, after $label"
  }
  # With kills a send takes WC_KILL_LEAD + WC_KILL_GAP (0.53 + 0.70 s), not 0.45 s (series-100-m55b.sh).
  eval "$(declare -f plan_seconds | sed '1s/plan_seconds/lib_plan_seconds/')"
  plan_seconds() {
    local t e f; t=$(lib_plan_seconds)
    for e in "${PLAN[@]}"; do IFS=$'\t' read -r -a f <<< "$e"; case "$e" in *$'\t'WC_KILLS=1*) t=$((t + f[3] * (530 + 700 - 450) / 1000 + 6));; esac; done
    echo "$t"
  }
  CMD="WC_LOOP=1 WC_DELAY=45 WC_JITTER=15 WC_KEYS=wtype"
  TERM_BASE="WC_MMAPPER=1 WC_GMCP=vitals WC_GMCP_TCP=1"
  plan_profile "$W69_PROFILE"
  for spec in ${W69_RUNS:?}; do
    id=${spec%%:*} i=${spec#*:}
    c=${id%%/*} ws=${id#*/}; what=${ws%.*} sc=${ws##*.}
    t=; [ "$sc" != c ] || t=" $CMD"
    ps=- n=$N_TERM
    case $what in
      off) ps=def n=$N_OFF kv="WC_WEATHER=off WC_CLOCK=day WC_GMCP=vitals$t";;
      day|tipday) ps=def n=$N_SKY kv="WC_WEATHER=on WC_CLOCK=day WC_GMCP=vitals$t";;
      night|tipnight) ps=def n=$N_SKY kv="WC_WEATHER=on WC_CLOCK=night WC_GMCP=vitals$t";;
      cloudy) ps=def n=$N_SKY kv="WC_WEATHER=clouds WC_CLOCK=day WC_GMCP=vitals$t";;
      direct) kv="WC_GMCP=vitals$t";;
      mmapper) kv="WC_MMAPPER=1$t";;
      mmapper-gmcp) kv="$TERM_BASE$t";;
      loaded) case $c in kitty) kv="$TERM_BASE WC_TT_CONFIG=$LOADED/tt/loaded.tin$t";; mudlet) kv="$TERM_BASE WC_MUDLET_XML=$LOADED/mudlet/loaded.xml$t";; *) echo "no loaded profile for $c" >&2; exit 1;; esac;;
      cockpit) kv="$TERM_BASE WC_KITTY_CMD=$LOADED/cockpit/cockpit-bench.sh WC_CPU_MARK=WC_COCKPIT_RUN=$COCKPIT_HOME WC_WARM=25$t";;
      powwow) kv="$TERM_BASE WC_CLIENT=powwow$t";;
      powwow-loaded) kv="$TERM_BASE WC_CLIENT=powwow WC_POWWOW_CONFIG=$PW_PROFILE$t";;
      timers) ps=tmp n=$N_MOVE kv="WC_WEATHER=off WC_CLOCK=day WC_GMCP=vitals WC_GROUP_HZ=3";;
      stats) ps=stats n=$N_MOVE kv="WC_WEATHER=off WC_GMCP=vitals WC_KILLS=1 WC_KILL_PROBE=570";;
      start) n=0 kv="WC_START=1 WC_IDLE=$START_IDLE";;
      *) echo "unknown cell $id" >&2; exit 1;;
    esac
    case "$c/$ps" in kitty/-|mudlet/-|firefox*/*|chromium/*) ;; *) echo "cell $id: a page state for a terminal" >&2; exit 1;; esac
    # shellcheck disable=SC2086
    plan "$BLOCK r$i $c $ws" "$c" "$ps" "$n" $kv
  done
  # For the caller's sum: the lib's seconds, the guard's 5 s and the pause's 4 s a run.
  [ -z "$DRY" ] || echo "W69_SECONDS=$(($(plan_seconds) + 9 * (${#PLAN[@]} - 1)))"
  series_run
  exit
fi

# ----------------------------------------------------------------- the series
PLANF=$S/series-m69.plan
LOG=$S/series-m69.log
HYPR=notes/research/balloons/pacing/glass/hypr-idle.sh
mkdir -p "$S"
SKIES=${SKIES:-off day night cloudy}
PAGES=; for c in firefox0 firefox chromium; do for sky in $SKIES; do for sc in u c; do PAGES="$PAGES $c/$sky.$sc"; done; done; done
TERM4="kitty/direct.u kitty/direct.c kitty/mmapper.u kitty/mmapper.c mudlet/mmapper.u mudlet/mmapper.c"
TERM2=; for w in kitty/mmapper-gmcp kitty/loaded mudlet/loaded kitty/cockpit kitty/powwow kitty/powwow-loaded; do TERM2="$TERM2 $w.u $w.c"; done
MOVERS="firefox0/timers.u firefox/timers.u chromium/timers.u firefox0/stats.u firefox/stats.u chromium/stats.u"
A=firefox B=firefoxu
TIP=("$A/tipday.u $B/tipday.u $B/tipnight.u $A/tipnight.u" "$B/tipday.u $A/tipday.u $A/tipnight.u $B/tipnight.u" "$A/tipnight.u $B/tipnight.u $B/tipday.u $A/tipday.u" "$B/tipnight.u $A/tipnight.u $A/tipday.u $B/tipday.u")
START="firefox0/start.u firefox/start.u firefox/start.u firefox0/start.u firefox0/start.u firefox/start.u"
PROFILES=(performance balanced balanced performance performance balanced balanced performance)
EXTRA_BLOCKS=" 1 3 6 8 "
# One line a block: name, profile, the runs in their order as cell:round (the round counts the cell's runs in that profile).
declare -A ROUND
# (No command substitution around `line`: the counters live in this shell.)
line() { local name=$1 p=$2 id out=; for id in $3; do ROUND[$p|$id]=$((${ROUND[$p|$id]:-0} + 1)); out="$out $id:${ROUND[$p|$id]}"; done; printf '%s\t%s\t%s\n' "$name" "$p" "${out# }" >> "$PLANF.new"; }
shuffled() { printf '%s\n' $1 | shuf | paste -sd' ' -; }
if [ -n "$SMOKE" ]; then
  PLANF=$S/series-m69-smoke.plan LOG=$S/series-m69-smoke.log
  N_OFF=${SMOKE_N:-8} N_SKY=${SMOKE_N:-8} N_TERM=${SMOKE_N:-8} N_MOVE=${SMOKE_N:-8} START_IDLE=10
  if [ ! -s "$PLANF" ] || [ -n "$REPLAN" ]; then
    rm -f "$PLANF.new"
    line m69smoke-1-b balanced "$PAGES"
    line m69smoke-2-b balanced "$TERM4 $TERM2"
    line m69smoke-3-b balanced "$MOVERS ${TIP[0]} firefox0/start.u firefox/start.u"
    line m69smoke-4-p performance "firefox0/off.u kitty/mmapper.u"
    mv "$PLANF.new" "$PLANF"
  fi
elif [ ! -s "$PLANF" ] || [ -n "$REPLAN" ]; then
  rm -f "$PLANF.new"
  for i in 1 2 3 4 5 6 7 8; do
    p=${PROFILES[$((i - 1))]}; cells="$PAGES $TERM4"
    case "$EXTRA_BLOCKS" in *" $i "*) cells="$cells $TERM2";; esac
    line "$(printf 'm69-%02d-%s' $i ${p:0:1})" "$p" "$(shuffled "$cells")"
  done
  for i in 9 10 11 12; do
    k=$((i - 9)); sing=$(shuffled "$MOVERS")
    if [ $((k % 2)) -eq 0 ]; then runs="${TIP[$k]} $sing"; else runs="$sing ${TIP[$k]}"; fi
    line "$(printf 'm69-%02d-movers' $i)" balanced "$runs"
  done
  line m69-13-start balanced "$START"
  mv "$PLANF.new" "$PLANF"
fi
mapfile -t PLAN_LINES < "$PLANF"
want_block() { [ -z "$BLOCKS" ] && return 0; case " $BLOCKS " in *" $1 "*) return 0;; esac; return 1; }

locked() { loginctl show-session "$(loginctl | awk -v u="$USER" '$3==u{print $1; exit}')" -p LockedHint --value 2>/dev/null; }
bat() { cat /sys/class/power_supply/BAT*/status 2>/dev/null | paste -sd, -; }
state() { echo "bat=$(bat) locked=$(locked) profile=$(powerprofilesctl get) load=$(cut -d' ' -f1 /proc/loadavg)"; }
# Why the series may not start or go on; empty when it may. (Between blocks the profile is balanced: the lib sets a
# block's profile and puts the saved one back.)
unfit() {
  local why=
  case "$(bat)" in *Discharging*) why="on battery";; esac
  [ "$(locked)" = no ] || why="${why:+$why, }screen locked (LockedHint=$(locked))"
  [ "$(powerprofilesctl get)" = balanced ] || why="${why:+$why, }power profile $(powerprofilesctl get), not balanced"
  echo "$why"
}
builds_ok() {
  [ -f "$S/dist-main/index.html" ] && [ -s "$S/dist-main.commit" ] || { echo "no $S/dist-main or its .commit"; return 1; }
  local built; built=$(awk '$1 == "main" { print $2 }' "$S/dist-main.commit")
  [ -n "$built" ] || { echo "dist-main.commit does not say main"; return 1; }
  # The build is main's: the same shipped files as main now (tool and doc commits after the build are fine).
  git diff --quiet "$built" main -- src public index.html package.json package-lock.json vite.config.ts tsconfig.json || { echo "main changed what ships since dist-main ($built): rebuild"; return 1; }
  return 0
}
# /home/ole/MUME unchanged since the stamp (it is only ever read).
mume_check() {
  local dirty newer
  dirty=$(git --no-optional-locks -C /home/ole/MUME status --porcelain 2>&1 | wc -l)
  newer=$(find /home/ole/MUME -newer "$1" -not -path '/home/ole/MUME/.git*' 2>/dev/null | head -3 | paste -sd, -)
  echo "mume: porcelain $dirty lines, newer: ${newer:-none}"
}

if [ -n "$DRY" ]; then
  t=0 k=0 runs=0
  for line in "${PLAN_LINES[@]}"; do
    IFS=$'\t' read -r name p r <<< "$line"; k=$((k + 1))
    want_block $k || continue
    out=$(env DRY=1 S102C="$S" W69_BLOCK="$name" W69_PROFILE="$p" W69_RUNS="$r" N_OFF="$N_OFF" N_SKY="$N_SKY" N_TERM="$N_TERM" N_MOVE="$N_MOVE" START_IDLE="$START_IDLE" "$SELF") || { echo "$out"; exit 1; }
    s=$(echo "$out" | sed -n 's/^W69_SECONDS=//p')
    echo "block $k $name ($p): $(echo "$r" | wc -w) runs, about $(((s + 60) / 60)) min"
    [ -z "$VERBOSE" ] || echo "$out" | grep '^  '
    t=$((t + s + 60)); runs=$((runs + $(echo "$r" | wc -w)))
  done
  echo "M69${SMOKE:+ SMOKE}: $runs runs in ${BLOCKS:+blocks $BLOCKS of }${#PLAN_LINES[@]} blocks, about $((t / 60)) min ($(date +%T) -> $(date -d "+$t seconds" +%T)); plan $PLANF"
  echo "now: $(state); unfit: $(unfit | sed 's/^$/no/'); build: $(builds_ok > /dev/null 2>&1 && echo "ok ($(cat "$S/dist-main.commit"))" || echo "NOT ready ($(builds_ok 2>&1 | paste -sd';' -))")"
  exit 0
fi

b=$(builds_ok) || { echo "ABORT: $b" >&2; exit 1; }
for t in wtype jq hyprctl powerprofilesctl shuf node flatpak tmux rsync; do command -v $t > /dev/null || { echo "ABORT: $t is missing" >&2; exit 1; }; done
[ ! -e "$S/MEASURING" ] || { echo "ABORT: MEASURING exists: $(cat "$S/MEASURING")" >&2; exit 1; }
u=$(unfit); [ -z "$u" ] || { echo "ABORT: $u" >&2; exit 1; }
echo "M69${SMOKE:+ smoke} $(date -Is) pid $$" > "$S/MEASURING"
systemd-inhibit --what=idle:sleep --who=wcbench-m69 --why="measurements" sleep infinity > /dev/null 2>&1 &
INHIBIT=$!
trap 'rm -f "$S/MEASURING"; kill $INHIBIT 2> /dev/null; [ "$(powerprofilesctl get)" = balanced ] || powerprofilesctl set balanced' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM
echo "# $(date -Is) M69${SMOKE:+ SMOKE} start pid $$  $(state)  $(firefox --version) / $(chromium --version) / $(uname -r)  build $(cat "$S/dist-main.commit")  tools $(git rev-parse --short=8 HEAD)  N_OFF=$N_OFF N_SKY=$N_SKY N_TERM=$N_TERM N_MOVE=$N_MOVE${BLOCKS:+ BLOCKS=$BLOCKS}" | tee -a "$LOG"
k=0
for line in "${PLAN_LINES[@]}"; do
  IFS=$'\t' read -r name p r <<< "$line"; k=$((k + 1))
  want_block $k || continue
  resume="go on with BLOCKS=\"$(seq -s' ' $k ${#PLAN_LINES[@]})\""
  u=$(unfit); [ -z "$u" ] || { echo "# $(date +%T) STOP before $name: $u; $resume" | tee -a "$LOG"; exit 1; }
  h=$(HYPR_IDLE_WS=${BENCH_WS:-9} $HYPR 10 3) || { echo "# $(date +%T) STOP before $name: $h; $resume" | tee -a "$LOG"; exit 1; }
  # A block run before (a STOP): its files kept aside.
  if [ -e "$S/$name.txt" ]; then old=$S/$name.aborted-$(date +%H%M%S); mkdir -p "$old"; mv "$S/$name.txt" "$S/$name.log" "$S/$name" "$old/" 2> /dev/null; echo "# $name was there: moved to $old" | tee -a "$LOG"; fi
  stamp=$S/.stamp-$name; touch "$stamp"
  echo "# $(date +%T) block $k $name ($p; $(echo "$r" | wc -w) runs)  $(state)  $h" | tee -a "$LOG"
  env S102C="$S" W69_BLOCK="$name" W69_PROFILE="$p" W69_RUNS="$r" W69_ROOT=$$ N_OFF="$N_OFF" N_SKY="$N_SKY" N_TERM="$N_TERM" N_MOVE="$N_MOVE" START_IDLE="$START_IDLE" NIGHT_MAX="$NIGHT_MAX" DAY_MIN="$DAY_MIN" CLOUD_MAX="$CLOUD_MAX" "$SELF" > "$S/$name.log" 2>&1 || { echo "# $(date +%T) STOP: $name failed ($(tail -1 "$S/$name.log")); $resume" | tee -a "$LOG"; exit 1; }
  echo "# $(date +%T) block $name ended  $(state)  $(HYPR_IDLE_WS=${BENCH_WS:-9} $HYPR 10 3)  INVALID lines: $(grep -c '^# INVALID' "$S/$name.txt")  $(mume_check "$stamp")" | tee -a "$LOG"
done
echo "# $(date -Is) M69${SMOKE:+ SMOKE} end  $(state)" | tee -a "$LOG"
if [ -z "$SMOKE" ] && [ -z "$NO_REDUCE" ]; then
  node notes/research/latency/m69-numbers.mjs --json notes/research/latency/review/m69-numbers.json --facts notes/research/latency/page/m69-facts.json > "$S/series-m69-reduced.txt" 2>&1
  echo "reduced: $S/series-m69-reduced.txt" | tee -a "$LOG"
fi
