#!/bin/bash
# Stage 93, block M9: the report series. The client as it is now (main 2b854792: ADR 0190 the map through a 2D
# canvas, ADR 0191 a page at rest paints nothing; the build dist-final, served on 5412) in Firefox, Firefox with
# layout.frame_rate 0 and Chromium, with combinations of weather, map, caret blink and counting stones, against
# tt++ in kitty, direct and through MMapper (plain and with rooms), as controls (block M8 has the terminals in full).
#
# Every browser run: all panes on (but `nomap`), the game clock seeded to a day (WC_CLOCK=day: 12:00, synced to
# the minute, so the menu bar's ring ticks as in play and the weather's sky is the day's).
# Scenes:  u text = unprompted text (WC_GMCP=vitals), u map = unprompted, the map moves (WC_GMCP=1),
#          c text / c map = after a command (the reply 45 ± 15 ms after the key).
# States:  w-on   the weather effects on, a settled clear day outdoors (the fixture's Char.Vitals weather " ")
#          w-off  the weather off (the quiet page)
#          w-rain the weather on and the server's Char.Vitals say rain (WC_WEATHER=rain; `heavy`, `snow` exist too)
#          blink  w-off with the caret's blink on;  nomap  w-off with the map pane off
#          stones w-off with four spell stones counting down on the Character card (WC_STONES=1)
# After the two rounds: one run per browser state for Firefox and Chromium with 30 sends and 20 s at rest
# (WC_IDLE=20): pictures per second at rest.
#
# The machine must be at rest (it idles at about 4 W; a background load makes the browsers about 5 ms faster).
. "$(dirname "$0")/series-93-lib.sh"
# BLOCK_NAME and ONLY (a grep -E pattern on "client|label") are for trials: another result file, a part of the plan.
series_init "${BLOCK_NAME:-m9}" "$S93/dist-final" v13
SERIES_NOTE="dist-final = main 2b854792 (settings version 13) / game clock seeded: day, 12:00, to the minute / kitty direct, through MMapper $(flatpak info org.mume.MMapper 2>/dev/null | awk '/Version:/{print $2}') and through it with rooms (its window on workspace 8) / the machine must be at rest"
N=${N:-120}
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
B="WC_CLOCK=day"
for r in ${ROUNDS:-1 2}; do
  entries=()
  for c in firefox firefox0 chromium; do
    for w in on off; do
      entries+=("$c|u text w-$w|all-on|$B~WC_WEATHER=$w~WC_GMCP=vitals" "$c|u map w-$w|all-on|$B~WC_WEATHER=$w~WC_GMCP=1" "$c|c text w-$w|all-on|$B~WC_WEATHER=$w~WC_GMCP=vitals~$CMD")
    done
    entries+=("$c|u text w-rain|all-on|$B~WC_WEATHER=rain~WC_GMCP=vitals")
    entries+=("$c|u text blink|all-on|$B~WC_WEATHER=off~WC_BLINK=on~WC_GMCP=vitals")
    entries+=("$c|u text nomap|minus-map|$B~WC_WEATHER=off~WC_GMCP=vitals")
    entries+=("$c|u text stones|all-on|$B~WC_WEATHER=off~WC_STONES=1~WC_GMCP=vitals")
  done
  entries+=("firefox|c map w-off|all-on|$B~WC_WEATHER=off~WC_GMCP=1~$CMD")
  # The terminals: controls only (block M8 has the whole matrix, Mudlet too).
  entries+=("kitty|u direct|-|WC_WAY=direct" "kitty|c direct|-|WC_WAY=direct~$CMD" "kitty|u mmapper|-|WC_MMAPPER=1" "kitty|c mmapper|-|WC_MMAPPER=1~$CMD" "kitty|u mmapper rooms|-|WC_MMAPPER=1~WC_MMAPPER_ROOMS=1" "kitty|c mmapper rooms|-|WC_MMAPPER=1~WC_MMAPPER_ROOMS=1~$CMD")
  while IFS='|' read -r c l s kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "M9 r$r $c $l" "$c" "$s" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | grep -E -- "${ONLY:-.}" | shuf)
done
# At rest: 30 sends, then 20 s with nothing sent.
if [ "${IDLE:-1}" != 0 ]; then
  entries=()
  for c in firefox chromium; do
    entries+=("$c|w-on|WC_WEATHER=on" "$c|w-off|WC_WEATHER=off" "$c|w-rain|WC_WEATHER=rain" "$c|blink|WC_WEATHER=off~WC_BLINK=on" "$c|stones|WC_WEATHER=off~WC_STONES=1")
  done
  while IFS='|' read -r c l kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "M9 idle $c $l" "$c" all-on 30 "$B" WC_GMCP=vitals WC_IDLE=20 "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | grep -E -- "${ONLY:-.}" | shuf)
fi
series_run
