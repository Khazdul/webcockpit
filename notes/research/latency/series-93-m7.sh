#!/bin/bash
# Stage 93, block M7: the built change (main 6bbfba81, ADR 0190: dist-built, served on 5414)
# against the build before it (dist-base, on 5412), in one shuffled series.
# Scenes (quiet page): ut = unprompted text only, um = unprompted, the map moves,
# bu = ut with the caret's blink on, ct = after a command, text only.
. "$(dirname "$0")/series-93-lib.sh"
series_init m7 "$S93/dist-base"
N=${N:-120}
BUILT=WC_URL=http://localhost:5414/
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
if [ -z "$DRY" ]; then
  (cd "$REPO" && exec node node_modules/vite/bin/vite.js preview --outDir "$S93/dist-built" --port 5414 --strictPort) > "$S93/preview-m7-built.log" 2>&1 &
  BUILT_PID=$!
  trap 'kill $BUILT_PID 2>/dev/null' EXIT   # series_run sets its own EXIT trap; cleanup93 below chains both
  sleep 3
  ss -ltnH "sport = :5414" | grep -q . || { echo "ABORT: no preview on 5414" >&2; exit 1; }
fi
for r in 1 2; do
  entries=("kitty|ut|-|WC_GMCP=vitals")
  for c in firefox firefox0 chromium; do
    entries+=("$c|ut built|all-on|WC_GMCP=vitals~$BUILT" "$c|um built|all-on|WC_GMCP=1~$BUILT" "$c|ct built|all-on|WC_GMCP=vitals~$CMD~$BUILT" "$c|um base|all-on|WC_GMCP=1")
  done
  entries+=("firefox|ut base|all-on|WC_GMCP=vitals" "firefox|bu built|all-on|WC_GMCP=vitals~WC_BLINK=on~$BUILT")
  while IFS='|' read -r c l s kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "M7 r$r $c $l" "$c" "$s" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | shuf)
done
( series_run ); rc=$?
[ -z "$BUILT_PID" ] || kill "$BUILT_PID" 2>/dev/null
exit $rc
