#!/bin/bash
# STAGE 98: DO NOT RUN. Its recorder follows each balloon with a moving box and degrades Hyprland 0.57 (README.md).
echo "glass-97.sh is retired (stage 98): use glass-98.sh (README.md)" >&2; exit 1
# Stage 97 lead 1 (M38): the balloons' flight on the glass. The bench (series-93-lib.sh, commit-bench.mjs) runs the real,
# headed system Firefox (or Chromium) on a production build with balloons up (`bal:S`), and beside it `glass-cap`
# copies the screen around the balloon on every frame the compositor renders and finds two markers the run's CSS
# puts on it (magenta on `.wc-balloon`: the flight; cyan on `.rig-envb`: a swinging part). Analysis: glass-metrics.mjs.
#
#   BLOCK_NAME=m38-x DIST_NAME=dist-t97 PROFS="power-saver balanced" CLIENTS="firefox0 firefox" \
#     CANDS="bal:10,bal-seed:1 bal:10,bal-seed:1,bal-clock:frames" ROUNDS="1" notes/research/balloons/pacing/glass/glass-97.sh
#
# Per run: N sends (default 80, the `u` scene: the cost line `cost sends` is the watts, no recorder running), then
# WC_IDLE s (default 45) with nothing sent, in which the recorder runs CAP_SECS (default 30) from CAP_DELAY s
# (default 5) after the idle phase starts (CAP=sends: from the sends phase instead; the idle phase then has no recorder).
# Dumps: $S93/<block>/<run>.glass.txt (the recorder), .phase (the bench's phase marks), .json/.out (the bench's).
# The power profile is restored by the lib (and to balanced by this script's trap, whatever happens).
# WARNING: see glass-cap.c: the recorder as written degrades Hyprland 0.57 until it is restarted (M38).
HERE=$(cd "$(dirname "$0")" && pwd)
export S93=${S93:-$HOME/.cache/webcockpit-latency/s97}
. "$HERE/../../../latency/series-93-lib.sh"
series_init "${BLOCK_NAME:?}" "$S93/${DIST_NAME:-dist-t97}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-t97} / profiles ${PROFS:-balanced} / candidates ${CANDS} / glass recorder $CAP ${CAP_SECS:-30} s"
GLASS=${GLASS:-$S93/glass-cap}
N=${N:-80}
MARK='.wc-balloon::after{content:"";position:absolute;left:0;top:0;width:10px;height:10px;background:#f0f}.rig-envb::after{content:"";position:absolute;left:0;top:0;width:10px;height:10px;background:#0ff}'
[ -x "$GLASS" ] || { echo "ABORT: no $GLASS (glass/build.sh)" >&2; exit 1; }

# The lib's run, wrapped: the recorder waits for the bench's phase mark, records, and is waited for (by PID).
eval "$(declare -f run | sed '1s/^run /lib_run /')"
run() {
  local label=$1 name; name=$(echo "$label" | tr ' /' '__')
  local pf=$DUMPS/$name.phase gf=$DUMPS/$name.glass.txt
  rm -f "$pf" "$gf"
  export WC_PHASE_FILE=$pf
  local want=${CAP:-idle} delay=${CAP_DELAY:-5}
  (
    for _ in $(seq 3000); do grep -q "^$want " "$pf" 2>/dev/null && break; grep -q '^end ' "$pf" 2>/dev/null && exit 0; sleep 0.1; done
    grep -q "^$want " "$pf" 2>/dev/null || exit 0
    sleep "$delay"
    exec "$GLASS" "${CAP_SECS:-30}" "$gf" "${CAP_BOX:-128}"
  ) &
  local cap=$!
  lib_run "$@"
  # the recorder ends by itself (CAP_SECS); a run that ended early leaves it waiting at most 300 s: stop it
  kill -0 "$cap" 2>/dev/null && { sleep 1; kill "$cap" 2>/dev/null; }
  wait "$cap" 2>/dev/null
  unset WC_PHASE_FILE
  [ -s "$gf" ] && echo "# glass: $(grep -c '^[0-9]' "$gf") frames recorded ($gf)" >> "$OUT" || echo "# glass: NO RECORDING" >> "$OUT"
}

restore_balanced() { powerprofilesctl set balanced 2>/dev/null; }
trap 'cleanup; restore_balanced' EXIT

for r in ${ROUNDS:-1}; do
  for p in ${PROFS:-balanced}; do
    plan_profile "$p"
    entries=()
    for c in ${CLIENTS:-firefox0}; do
      for cand in ${CANDS:?}; do entries+=("$c|$cand"); done
    done
    while IFS='|' read -r c cand; do
      plan "${BLOCK_NAME} r$r $p $c $cand" "$c" all-on "$N" "WC_CLOCK=day" "WC_WEATHER=on" "WC_GMCP=vitals" "WC_IDLE=${IDLE:-45}" "WC_TRIAL=wx-sky:quiet,$cand" "WC_CSS=$MARK"
    done < <(printf "%s\n" "${entries[@]}" | grep -vE -- "${EXCLUDE:-^$}" | { if [ -n "$NOSHUF" ]; then cat; else shuf; fi; })
  done
done
series_run
# series_run's own EXIT trap (cleanup) replaced ours: put the profile back here too
restore_balanced
