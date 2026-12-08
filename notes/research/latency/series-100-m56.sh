#!/bin/bash
# Stage 100 M56 (goal 2): the movers of movers-100.md that may hold the text in default play, against the text. One
# build, dist-t100b (trial/100); the arm is the trial flag (WC_TRIAL, src/bench100.ts):
#   none    as main
#   rest3   rest-fps:3, the body module's resting/sleeping vignette at 3 Hz instead of FPS_SLOW 12 (rest, sleep only;
#           3 is FPS_STILL: the loop crawls at 3 Hz and Chromium goes on the page path too, PAGE_MAX_FPS_GPU = 3)
#   fog4    fog-fps:4, fog at 4 Hz instead of 12 (fog only; a screen: below the ≈ 6 Hz at which default Firefox's
#           compositor keeps observing vsync, above FPS_STILL so Chromium stays on the placeholders)
#   mhp     map-hp:off, no map frame for an HP-only change (fight only)
# Clients: chromium (text by S3), firefox (default Firefox, rule W), firefox0 (layout.frame_rate 0, rule W; rest only).
# One block per call (run-m56.sh); RUNS is space-separated `client:state.arm[:n]` (n runs, default 1), shuffled within
# the block. Each run: N (80) unprompted sends every 0.3-0.6 s (WC_GMCP=vitals: Char.Vitals in each reply), then IDLE
# (60) s at rest (package W, client CPU). The panes are the lib's all-on (character, group, comm, map). States:
#   stand   weather on, indoors (Char.Vitals weather null), day (the game clock seeded at 12:00), position standing:
#           the control for rest and sleep
#   rest    as stand, position resting: the body vignette (body.ts, 12 Hz; Firefox's page path)
#   sleep   as stand, position sleeping (the vignette deeper, the same rate)
#   fog     weather on, indoors, day (as stand), fog '-' (light; FOG_SYM): the fog module at 12 Hz. The fog fades in at
#           FOG_RATE (1/40 a second, 20 s to light fog, after a 3 s dwell) and every module runs at FPS_FAST while it
#           does, so these runs warm up FOG_WARM (35) s. Indoors, not outdoors: the fog module does not look at
#           indoors/outdoors (src/weather/director.ts `out.fog`), and a clear day outdoors has the day life's birds
#           (daylife.ts, BIRD_FPS 60, now and then, random): in the smoke one outdoor run spent its whole sends on the
#           placeholders at 60 Hz. Indoors stand is the fog's control. FOG_OUTDOORS=1: outdoors clear (' ') instead.
#   fight   weather off, the map shown with a position (one Room.Info at login) and a new exact HP in each reply's
#           Char.Vitals (WC_HP_FIGHT): the token feed sends the worker the HP fraction, the map posts a frame per reply
# The verify adds m56: the trial flags as the page read them, the map client's frames and the token feed's sends and
# skips (window.__wcTrial100.map), the map's tokens drawn (data-map-tokens: tokens/plus/arcs) and the weather worker's
# stats (frames, the page path's posts and shows, the loop's rate and content rate, per module frames, frames on the
# page path and the last rate). The reducer (reduce-m56.mjs) checks each run against its state and arm.
. "$(dirname "$0")/series-93-lib.sh"
PORT=${M56_PORT:-5511}
[ "$PORT" != 5173 ] || exit 1
series_init "${BLOCK_NAME:-m56}" "$S93/${DIST_NAME:-dist-t100b}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-t100b} = $(cat "$S93/${DIST_NAME:-dist-t100b}.commit" 2>/dev/null) / profile balanced / idle ${IDLE:-60} s / the machine must be at rest"
VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); const T = window.__wcTrial100; const mp = document.querySelector('[data-map-tokens]'); const m56 = { trialLS: localStorage.getItem('wc-trial'), restFps: T ? T.restFps : null, fogFps: T ? T.fogFps : null, mapHpOff: T ? T.mapHpOff : null, map: T ? { ...T.map } : null, tokens: mp ? mp.dataset.mapTokens : null, tokenHp: mp ? mp.dataset.mapTokenHp ?? null : null, at: Math.round(performance.now()) }; return (T && T.wx ? T.wx() : Promise.resolve(null)).then((s) => ({ ...base, m56: { ...m56, wx: s ? { frames: s.frames, idle: s.idle, path: s.path ?? null, rate: s.t100 ? s.t100.rate : null, content: s.t100 ? s.t100.content : null, rest: s.t100 ? s.t100.restFps : null, fog: s.t100 ? s.t100.fogFps : null, mods: s.t100 ? s.t100.mods : null } : null } }));"
N=${N:-80}
IDLE=${IDLE:-60}
FOG_SYM=${FOG_SYM:--}
FOG_WARM=${FOG_WARM:-35}
B="WC_GMCP=vitals~WC_IDLE=$IDLE"
IN="WC_WEATHER=indoors~WC_CLOCK=day"
# state.arm -> pane state | extra KEY=VALUE (~-joined)
st() {
  local s=${1%%.*} a=${1#*.} t
  case $a in none) t=;; rest3) t=rest-fps:3;; fog4) t=fog-fps:4;; mhp) t=map-hp:off;; *) echo "unknown arm $a" >&2; return 1;; esac
  case $s.$a in stand.none|rest.none|rest.rest3|sleep.none|sleep.rest3|fog.none|fog.fog4|fight.none|fight.mhp) ;; *) echo "no arm $a for $s" >&2; return 1;; esac
  case $s in
    stand) echo "all-on|$B~$IN~WC_POSITION=standing${t:+~WC_TRIAL=$t}";;
    rest) echo "all-on|$B~$IN~WC_POSITION=resting${t:+~WC_TRIAL=$t}";;
    sleep) echo "all-on|$B~$IN~WC_POSITION=sleeping${t:+~WC_TRIAL=$t}";;
    fog) echo "all-on|$B~$([ -n "$FOG_OUTDOORS" ] && echo WC_WEATHER=clear~WC_CLOCK=day || echo "$IN")~WC_FOG=$FOG_SYM~WC_WARM=$FOG_WARM${t:+~WC_TRIAL=$t}";;
    fight) echo "all-on|$B~WC_WEATHER=off~WC_HP_FIGHT=1${t:+~WC_TRIAL=$t}";;
    *) echo "unknown state $s" >&2; return 1;;
  esac
}
entries=()
for spec in $RUNS; do
  IFS=: read -r c s n <<< "$spec"
  v=$(st "$s") || exit 1
  for i in $(seq "${n:-1}"); do entries+=("$c|$s|$i|${v%%|*}|${v#*|}"); done
done
while IFS='|' read -r c s i ps kv; do
  IFS='~' read -r -a kvs <<< "$kv"
  plan "$BLOCK_NAME r$i $c $s" "$c" "$ps" "$N" "${kvs[@]}"
done < <(printf '%s\n' "${entries[@]}" | shuf)
series_run
