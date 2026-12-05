#!/bin/bash
# Lead 6 runs: BLOCK_NAME=<block> RUNS="label|scene|flags|trace(0/1) ..." N=40 ./cr.sh
S93=$HOME/.cache/webcockpit-latency/s94
. /home/ole/proj/webcockpit/notes/research/latency/series-93-lib.sh
series_init "${BLOCK_NAME:-crtrace}" "$S93/dist-t94" v13
N=${N:-40}
CMD="WC_LOOP=1~WC_DELAY=45~WC_JITTER=15~WC_KEYS=wtype"
B="WC_CLOCK=day~WC_WEATHER=off"
for r in $RUNS; do
  IFS='|' read -r label sc flags tr extra <<< "$r"
  case $sc in u) kv="WC_GMCP=vitals";; c) kv="WC_GMCP=vitals~$CMD";; k) kv="WC_GMCP=vitals~${CMD%~WC_KEYS=*}~WC_KEYS=wtype-macro~WC_MACRO=1";; esac
  kv="$B~$kv~WC_CHROMIUM_ARGS=--autoplay-policy=no-user-gesture-required ${flags//,/ }"
  [ "$tr" = 1 ] && kv="$kv~WC_TRACE=$DUMPS/$label.trace.json"
  [ -n "$extra" ] && kv="$kv~$extra"
  IFS='~' read -r -a kvs <<< "$kv"
  plan "$label" chromium all-on "$N" "${kvs[@]}"
done
series_run
