#!/bin/bash
# Stage 101, goal 1: the clouds on the glass with the game going (commit-bench.mjs: a loopback MUME, a `look` reply
# with GMCP Room.Info and Char.Vitals weather WC_WEATHER at random intervals; the system browser, a fresh profile).
# One glass-cap process (serve --sky, one fixed box, frames kept) for the block; per run it records CAP_SECS from the
# start of the sends. Run under the MEASURING lock, Hyprland's idle checked before and after (hypr-idle.sh).
#   WC_URL=http://localhost:5601/ cloud-game-glass-101.sh <outdir> <run> ...   run: firefox | firefox-fr0 | chromium
#   WC_WEATHER (clouds), SENDS (40), CAP_SECS (14), GLASS_BOX (864,90,860,330), GLASS (s101 build)
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=$1; shift
mkdir -p "$OUT"
GLASS=${GLASS:-$HOME/.cache/webcockpit-latency/s101/goal1/glass/glass-cap}
BOX=${GLASS_BOX:-864,90,860,330}
CAP=${CAP_SECS:-14}
[[ "$WC_URL" != *:5173* ]] || { echo "ABORT: 5173" >&2; exit 1; }
export WC_TMP=${WC_TMP:-$HOME/.cache/webcockpit-latency/s101/goal1/tmp} WC_WEATHER=${WC_WEATHER:-clouds} WC_GMCP=${WC_GMCP:-1} WC_IDLE=${WC_IDLE:-4}
mkdir -p "$WC_TMP"
CTL=$OUT/glass.ctl; rm -f "$CTL"; mkfifo "$CTL"
"$GLASS" serve --box "$BOX" --sky --ctl "$CTL" --hypr-pid "$(pidof Hyprland)" --parent $$ 2>> "$OUT/glass.log" &
GP=$!
exec 9> "$CTL"
WS0=$(hyprctl activeworkspace -j | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')
hyprctl dispatch 'hl.dsp.focus({ workspace = 8 })' >/dev/null
for r in "$@"; do
  pf=$OUT/$r.phase; rm -f "$pf" "$OUT/$r.glass.txt" "$OUT/$r.glass.txt.done"
  case $r in
    firefox) m=firefox; prefs='{}';;
    firefox-fr0) m=firefox; prefs='{"layout.frame_rate":0}';;
    chromium) m=chromium; prefs='{}';;
  esac
  WC_PREFS=$prefs WC_PHASE_FILE=$pf node "$HERE/commit-bench.mjs" $m ${SENDS:-40} 0 ${WARM:-12} > "$OUT/$r.bench.txt" 2>&1 &
  BP=$!
  until grep -q '^sends' "$pf" 2>/dev/null || ! kill -0 $BP 2>/dev/null; do sleep 0.2; done
  echo "rec $CAP $OUT/$r.glass.txt $BOX $OUT/$r.frames" >&9
  wait $BP
  until [ -e "$OUT/$r.glass.txt.done" ]; do sleep 0.5; done
  echo "$r done: $(tail -2 "$OUT/$r.bench.txt" | tr '\n' ' ' | cut -c1-200)"
done
echo quit >&9; exec 9>&-
wait $GP
hyprctl dispatch "hl.dsp.focus({ workspace = $WS0 })" >/dev/null
