#!/bin/bash
# Stage 94, block M12: can the page keep the machine awake by itself (lead 1)? The trial build dist-t94
# (branch trial/94 = main + the keep-awake candidates behind localStorage['wc-trial'], src/core/trial-awake.ts),
# profile balanced, the weather off, the clock seeded. Candidates (CANDS, `none` = the same build with no flag):
#   spin:1 spin:2            workers in a busy loop
#   duty:1000:2000 duty:200:1000   a worker busy B µs of every P µs
#   tick:1000 tick:250       a worker that only wakes every P µs
#   audio worklet            a silent AudioContext; the same with a no-op AudioWorklet (autoplay allowed by pref/flag in every run)
#   mainping:1000 mainping:250   a worker's timer posts to the main thread (where the WebSocket is read) every P µs
# SCENES: u = unprompted text, c = after a command, m = unprompted with the map moving (a room), cm = a room after a command,
# k = after a command sent by a macro key (wtype's Ctrl+F8 -> `l`, WC_KEYS=wtype-macro + WC_MACRO=1: nothing typed in the input line; pages only).
# CLIENTS: firefox firefox0 chromium. Two rounds, each shuffled; tt++ in kitty through MMapper in every round.
# A run counts only when verify shows the candidate in `awake.running` (checked afterwards by the analysis).
. "$(dirname "$0")/series-93-lib.sh"
series_init "${BLOCK_NAME:-m12}" "$S93/dist-t94" v13
SERIES_NOTE="dist-t94 = trial/94 $(cd "$REPO" && git rev-parse --short trial/94) / profile balanced / weather ${WEATHER:-off}, clock seeded: day / candidates ${CANDS:-default} / the machine must be at rest"
N=${N:-120}
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
B="WC_CLOCK=day~WC_WEATHER=${WEATHER:-off}"
AUTO_FF='{"media.autoplay.default":0,"media.autoplay.blocking_policy":0'
[ -z "$PROFILE" ] || plan_profile "$PROFILE"
for r in ${ROUNDS:-1 2}; do
  entries=()
  for c in ${CLIENTS:-firefox chromium}; do
    case $c in firefox) pref="WC_PREFS=$AUTO_FF}";; firefox0) pref="WC_PREFS=$AUTO_FF,\"layout.frame_rate\":0}";; chromium) pref="WC_CHROMIUM_ARGS=--autoplay-policy=no-user-gesture-required";; esac
    # PAIRS="scene|candidate ...": those combinations only (instead of every candidate in every scene).
    for pair in ${PAIRS:-$(for cand in ${CANDS:-none spin:1 spin:2 duty:1000:2000 duty:200:1000 tick:1000 tick:250 audio worklet mainping:1000 mainping:250}; do for sc in ${SCENES:-u}; do echo "$sc|$cand"; done; done)}; do
      cand=${pair#*|}
      # Prefixes for the review's check F1 (r5): `strip+` moves the weather's canvases to an 8 px strip at the right edge
      # (off the output pane); `ap+` lets MozAfterPaint reach the page (the bench stores it in marks.paint).
      x=; xp=$pref
      while :; do case $cand in
        strip+*) cand=${cand#strip+}; x="$x~WC_CSS=.wc-weather-layer{left:auto!important;width:8px!important}";;
        ap+*) cand=${cand#ap+}; case $c in chromium) ;; *) xp="${pref%\}},\"dom.send_after_paint_to_content\":true}";; esac;;
        *) break;; esac; done
      # `wxoff`: no flag, the weather off (the reference inside a weather block, WEATHER=on).
      t=; case $cand in none) ;; wxoff) t="~WC_WEATHER=off";; wxon+*) t="~WC_WEATHER=on~WC_TRIAL=${cand#wxon+}";; *) t="~WC_TRIAL=$cand";; esac
      for sc in ${pair%%|*}; do
        case $sc in u) kv="WC_GMCP=vitals";; t) kv="WC_NOGMCP=1";; c) kv="WC_GMCP=vitals~$CMD";; m) kv="WC_GMCP=1";; cm) kv="WC_GMCP=1~$CMD";; k) kv="WC_GMCP=vitals~${CMD%~WC_KEYS=*}~WC_KEYS=wtype-macro~WC_MACRO=1";; esac
        entries+=("$c|$sc ${pair#*|}|all-on|$B~$kv~$xp$t$x")
      done
    done
  done
  [ -z "$PAIRS" ] || SCENES=$(for pair in $PAIRS; do echo "${pair%%|*}"; done | sort -u | tr '\n' ' ')
  entries+=("kitty|u mmapper|-|WC_MMAPPER=1")
  case " ${SCENES:-u} " in *" c "*) entries+=("kitty|c mmapper|-|WC_MMAPPER=1~$CMD");; esac
  case " ${SCENES:-u} " in *" m "*) entries+=("kitty|u mmapper rooms|-|WC_MMAPPER=1~WC_MMAPPER_ROOMS=1");; esac
  case " ${SCENES:-u} " in *" cm "*) entries+=("kitty|c mmapper rooms|-|WC_MMAPPER=1~WC_MMAPPER_ROOMS=1~$CMD");; esac
  while IFS='|' read -r c l s kv; do
    IFS='~' read -r -a kvs <<< "$kv"
    plan "${BLOCK_NAME:-M12} r$r $c $l" "$c" "$s" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | grep -E -- "${ONLY:-.}" | shuf)
done
series_run
