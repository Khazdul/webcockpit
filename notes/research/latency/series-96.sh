#!/bin/bash
# Stage 96 (copied from series-95-m21.sh): night, clouds and the balloons. Series template for blocks M31 and on (BLOCK_NAME), on the trial build
# dist-t96 (branch trial/96 = main + BENCH95 + the TRIAL96 flags wx-pmax:N, bal:S[:word[:N]]), profile balanced, the clock seeded (day), the weather ON
# unless a candidate says otherwise. CLOCK=night: the clock seeded to night (M29g). WEATHER=clouds etc.: the sky the server sends. Dumps under $S93 (run with S93=$HOME/.cache/webcockpit-latency/s96).
#
# The sky the bench controls (lead 1): every weather-on entry runs once per sky in SKIES (default "quiet busy"):
#   quiet  wx-sky:quiet  (a clear settled day: no birds or insects; the loop settles to 3 fps after ~5 s)
#   busy   wx-sky:busy   (a flock always on screen: the loop at 60 fps all the run)
#   free   no wx-sky     (the sky as it is: the uncontrolled reference of stage 94)
#   mixed  wx-sky:mixed[:ON:OFF] (MIX="8:12": a flock for ON s, none for OFF s, by the clock; M23)
# Math.random in the weather worker is seeded (wx-seed, default 1 with wx-sky; SEED=n to change it).
#
# CANDS (trial flags, comma-joined if several; `none` = no flag besides the sky, `wxoff` = the weather off, once per round):
#   wx-page  wx-page:2d  wx-page:still  wx-page:layer  wx-page:dirty  wx-page:auto  wx-page:auto:layer  wx-page:auto:dirty
#   wx-page:auto:T:HOLD (threshold fps, hold ms)  wx-page:scale:2  wx-scale:2  wx-maxfps:30  wx-desync  wx-cap:N ...
# Prefixes per candidate (as in series-94-m12.sh; `hide+` the weather's canvases display:none, its CSS left on: M24; `nofront+`, `noback+` one layer display:none: M25): `strip+` the weather's canvases in an 8 px strip at the right edge
# (off the output pane: the commit-holds-the-text check of M19), `ap+` MozAfterPaint to the page.
# EXCLUDE: an extended regex of entries ("client|scene sky cand|...") left out of the plan (as ONLY keeps).
# SCENES: u unprompted text, c after a typed command, k macro key, m a room (map moves), cm a room after a command.
# CLIENTS: firefox firefox0 (layout.frame_rate 0) chromium. Two rounds (ROUNDS), each shuffled; tt++ in kitty through
# MMapper in every round. PAIRS="scene|candidate ..." instead of every candidate in every scene.
#
# A run counts only when verify(end) shows: trial.flags with the candidate and the sky; for a weather-on run
# trial.wx.x95.sky equal to the sky and trial.wx.x95.byRate in line with it (quiet: most frames at 3 after the first
# ~150 at 30; busy: nearly all at 60); for wx-page:auto trial.wx.shownPath / x95.path ('page' quiet, 'ph' busy);
# for wx-page:dirty:check x95.checkBad 0. The verify line is the lib's VERIFY_PAGE (it carries trial.wx whole).
#
# Analysis (Firefox with the weather's placeholders on: rule W; see review/r5-method.md F1):
#   node notes/research/latency/review/scripts/r5/wrule.mjs "$S93/<block>"            # S3 against rule W per run
#   node notes/research/latency/review/scripts/r5/wrule.mjs "$S93/<block>" busy        # a filter on the file name
#   node notes/research/latency/review/scripts/r7text.mjs "$S93/<block>" --json out    # T, S2, watts, pictures/s
# A candidate without placeholders (wx-page path while it shows) needs the strip check (`strip+`) before S3 is trusted.
. "$(dirname "$0")/series-93-lib.sh"
series_init "${BLOCK_NAME:-m31}" "$S93/${DIST_NAME:-dist-t96}" v13
SERIES_NOTE="${NOTE:+$NOTE / }${DIST_NAME:-dist-t96} = ${TRIAL_BRANCH:-trial/96} $(cd "$REPO" && git rev-parse --short ${TRIAL_BRANCH:-trial/96}) / profile balanced / weather ${WEATHER:-on}, clock seeded: ${CLOCK:-day} / skies ${SKIES:-quiet busy} / candidates ${CANDS:-default} / the machine must be at rest"
N=${N:-80}
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
B="WC_CLOCK=${CLOCK:-day}~WC_WEATHER=${WEATHER:-on}"
[ -z "$PROFILE" ] || plan_profile "$PROFILE"
for r in ${ROUNDS:-1 2}; do
  entries=()
  for c in ${CLIENTS:-firefox firefox0 chromium}; do
    case $c in firefox) pref="";; firefox0) pref='WC_PREFS={"layout.frame_rate":0}';; chromium) pref="";; esac
    for pair in ${PAIRS:-$(for cand in ${CANDS:-none wxoff wx-page wx-page:layer wx-page:auto}; do for sc in ${SCENES:-u}; do echo "$sc|$cand"; done; done)}; do
      cand=${pair#*|}
      x=; xp=$pref
      while :; do case $cand in
        strip+*) cand=${cand#strip+}; x="$x~WC_CSS=.wc-weather-layer{left:auto!important;width:8px!important}";;
        stripph+*) cand=${cand#stripph+}; x="$x~WC_CSS=.wc-weather-ph{left:auto!important;width:8px!important}";; # stage 96 (r7 F2): the placeholders (wc-weather-ph since ADR 0194) in the strip
        hide+*) cand=${cand#hide+}; x="$x~WC_CSS=.wc-weather-layer{display:none!important}";;
        nofront+*) cand=${cand#nofront+}; x="$x~WC_CSS=.wc-weather-front{display:none!important}";;
        noback+*) cand=${cand#noback+}; x="$x~WC_CSS=.wc-weather-back{display:none!important}";;
        ap+*) cand=${cand#ap+}; case $c in chromium) ;; *) if [ -n "$xp" ]; then xp="${xp%\}},\"dom.send_after_paint_to_content\":true}"; else xp='WC_PREFS={"dom.send_after_paint_to_content":true}'; fi;; esac;;
        *) break;; esac; done
      if [ "$cand" = wxoff ]; then skies=off; else skies=${SKIES:-quiet busy}; fi
      for sky in $skies; do
        flags=
        case $sky in quiet|busy|mixed) flags="wx-sky:$sky${MIX:+:$MIX}${SEED:+,wx-seed:$SEED}";; esac
        case $cand in none|wxoff) ;; *) flags="${flags:+$flags,}$cand";; esac
        t=; case $cand in wxoff) t="~WC_WEATHER=off";; esac
        [ -z "$flags" ] || t="$t~WC_TRIAL=$flags"
        for sc in ${pair%%|*}; do
          case $sc in u) kv="WC_GMCP=vitals";; t) kv="WC_NOGMCP=1";; c) kv="WC_GMCP=vitals~$CMD";; m) kv="WC_GMCP=1";; cm) kv="WC_GMCP=1~$CMD";; k) kv="WC_GMCP=vitals~${CMD%~WC_KEYS=*}~WC_KEYS=wtype-macro~WC_MACRO=1";; esac
          entries+=("$c|$sc $sky ${pair#*|}|all-on|$B~$kv${xp:+~$xp}$t$x")
        done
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
    plan "${BLOCK_NAME:-M31} r$r $c $l" "$c" "$s" "$N" "${kvs[@]}"
  done < <(printf '%s\n' "${entries[@]}" | grep -E -- "${ONLY:-.}" | { if [ -n "$EXCLUDE" ]; then grep -vE -- "$EXCLUDE"; else cat; fi; } | shuf)
done
series_run
