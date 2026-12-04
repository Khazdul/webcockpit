#!/bin/bash
# Stage 93, block M2: Firefox Profiler recordings of a reply (recordings, not latency numbers).
# Default Firefox, the quiet page: all panes on, the map pane off, and Enter -> reply with all on.
# Profiles: ~/.cache/webcockpit-latency/s93/m2/*.profile.json (open in profiler.firefox.com).
. "$(dirname "$0")/series-93-lib.sh"
series_init m2 "$S93/dist-base"
export WC_GMCP=vitals
N=${N:-30}
plan "M2 firefox all-on profile" firefox all-on "$N" "WC_PROFILE=$S93/m2/all-on.profile.json"
plan "M2 firefox minus-map profile" firefox minus-map "$N" "WC_PROFILE=$S93/m2/minus-map.profile.json"
plan "M2 firefox all-on cmd profile" firefox all-on "$N" WC_LOOP=1 WC_DELAY=45 WC_JITTER=15 WC_KEYS=wtype "WC_PROFILE=$S93/m2/all-on-cmd.profile.json"
series_run
