#!/bin/bash
# M45 (stage 98, goal 3 follow-up): the balloons' 'asap' test on main as merged (9ac7d15c: the quiet page, the page's
# shared test, ADR 0197). M44's asap part (trial/98 run-m44.sh PARTS=asap, glass-98.sh CAP=none) adapted to the bench
# build dist-f98 (bench/98-feat 77fc9c43 = main's src + BENCH95/96/98): `bal:10` (BENCH96: a balloon 1 s after the
# weather starts, then every 10 s), no `bal-seed` (trial only). ASAP_N rounds (default 8), each round shuffled:
#   firefox0 (frame_rate 0) bal:10   must end 'timer'
#   firefox  (default)      bal:10   must end 'frames'
# Each run: WC_CLOCK=day, weather on, wx-sky:quiet, Char.Vitals, 10 sends, 15 s idle (M44's). Counted at the end by
# m45-count.mjs: data-wc-balloon-clock, data-wc-quiet-clock, the last test's verdict (data-wc-asap-gaps) and the
# quiet page's test count (window.__wcQuiet). Profile balanced (checked, never changed); Hyprland's idle CPU before and
# after (trial/98's hypr-idle.sh). Own port 5497 (never 5173).
#   notes/research/latency/run-m45.sh      (DRY=1: the plan)
export S93=${S93:-$HOME/.cache/webcockpit-latency/s98}
. "$(dirname "$0")/series-93-lib.sh"
PORT=5497
[ "$PORT" != 5173 ] || exit 1
HYPR=${HYPR_IDLE:-$REPO/../trial-98/notes/research/balloons/pacing/glass/hypr-idle.sh}
[ -x "$HYPR" ] || HYPR=/home/ole/proj/webcockpit/.claude/worktrees/trial-98/notes/research/balloons/pacing/glass/hypr-idle.sh
B=${BLOCK_NAME:-m45-asap}
series_init "$B" "$S93/${DIST_NAME:-dist-f98}" v13
SERIES_NOTE="M45 / ${DIST_NAME:-dist-f98} = bench/98-feat $(cd "$REPO" && git rev-parse --short bench/98-feat) / profile balanced / bal:10 / the 'asap' test as on main"
VERIFY_PAGE="const base = (() => { ${VERIFY_PAGE} })(); return { ...base, q: { quietClock: document.documentElement.dataset.wcQuietClock ?? null, quiet: window.__wcQuiet ? { at: performance.now(), mode: window.__wcQuiet.mode?.(), tests: window.__wcQuiet.tests?.(), steps: window.__wcQuiet.steps(), stepped: window.__wcQuiet.stepped() } : null } };"
MARK='.wc-balloon::after{content:"";position:absolute;left:0;top:0;width:10px;height:10px;background:#f0f}.rig-envb::after{content:"";position:absolute;left:0;top:0;width:10px;height:10px;background:#0ff}'
for r in $(seq "${ASAP_N:-8}"); do
  while read -r c; do
    plan "$B r$r balanced $c bal:10" "$c" all-on 10 "WC_CLOCK=day" "WC_WEATHER=on" "WC_GMCP=vitals" "WC_IDLE=15" "WC_TRIAL=wx-sky:quiet,bal:10" "WC_CSS=$MARK"
  done < <(printf '%s\n' firefox0 firefox | shuf)
done
if [ -n "$DRY" ]; then series_run; exit 0; fi
[ "$(profile)" = balanced ] || { echo "ABORT: profile $(profile), not balanced" >&2; exit 1; }
case "$(bat)" in *Discharging*) echo "ABORT: on battery" >&2; exit 1;; esac
[ -z "$(ss -ltnH 'sport = :4701')" ] || { echo "ABORT: port 4701 (the bench's server) is taken" >&2; exit 1; }
mkdir -p "$S93"
h0=$(HYPR_IDLE_WS=$BENCH_WS "$HYPR" 10 3); echo "# hyprland before $B: $h0" > "$S93/$B.hypr"
( series_run ); src=$?
h1=$(HYPR_IDLE_WS=$BENCH_WS "$HYPR" 10 3); echo "# hyprland after $B: $h1" >> "$S93/$B.hypr"
cat "$S93/$B.hypr" >> "$OUT"
powerprofilesctl set balanced 2>/dev/null
node "$(dirname "$0")/m45-count.mjs" "$OUT" | tee "$S93/$B.count.txt"
exit $src
