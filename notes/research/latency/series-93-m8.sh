#!/bin/bash
# Stage 93, block M8: tt++ in kitty and Mudlet connected through MMapper (the MUME mapper as a
# local proxy: client -> 127.0.0.1:4703 -> MMapper -> the bench's server), against the same
# clients connected directly, with Firefox on the production build as the browser reference.
# Scenes: u = unprompted text, c = after a command (reply 45 ± 15 ms after the key).
# Ways:   direct         the client on the server, the bench's `look` text (as every earlier series)
#         mmapper        through MMapper, the same text (XML mode: the prompt is a <prompt>, no room)
#         mmapper rooms  through MMapper, each reply a room in MUME's XML with Room.Info, the map moves
#         direct rooms   the direct control of `mmapper rooms`: the same visible text, plain (CONTROL=0 leaves it out)
# MMapper's window is on workspace 8, not composited: its favourable case (commit-bench.mjs, WC_MMAPPER).
# Keys: wtype for kitty and Firefox, XTEST for Mudlet in its own Xwayland (README §5, §6).
. "$(dirname "$0")/series-93-lib.sh"
series_init m8 "$S93/dist-base"
SERIES_NOTE="MMapper $(flatpak info org.mume.MMapper 2>/dev/null | awk '/Version:/{print $2}') (window on workspace 8, hidden) / Mudlet 5.1.2 in Xwayland :77, XTEST keys"
N=${N:-120}
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
for r in 1 2; do
  entries=()
  for c in kitty mudlet; do
    for sc in u c; do
      t=$([ $sc = u ] || echo "~$CMD")
      entries+=("$c|$sc direct|-|WC_WAY=direct$t" "$c|$sc mmapper|-|WC_MMAPPER=1$t" "$c|$sc mmapper rooms|-|WC_MMAPPER=1~WC_MMAPPER_ROOMS=1$t")
      [ "${CONTROL:-1}" = 0 ] || entries+=("$c|$sc direct rooms|-|WC_ROOMTEXT=1$t")
    done
  done
  for c in firefox0 firefox; do
    entries+=("$c|u|all-on|WC_GMCP=vitals" "$c|c|all-on|WC_GMCP=vitals~$CMD")
  done
  while IFS='|' read -r c l s kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "M8 r$r $c $l" "$c" "$s" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | shuf)
done
series_run
