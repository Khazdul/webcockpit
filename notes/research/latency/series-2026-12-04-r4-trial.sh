#!/bin/bash
# Round 2 after the method review. Results: $S/r4.txt, dumps and logs in $S/r4/
S=/tmp/claude-1000/s/233577194273/scratchpad
cd /home/ole/proj/webcockpit
OUT=$S/r4.txt
B=notes/research/latency/commit-bench.mjs
(nohup systemd-inhibit --what=idle:sleep --who=wcbench-r4 --why="measurements" sleep 3000 >/dev/null 2>&1 &)
(nohup npx vite preview --outDir $S/dist --port 5412 --strictPort > $S/preview.log 2>&1 &)
(nohup npx vite --port 5413 --strictPort > $S/dev.log 2>&1 &)
sleep 6
export WC_TMP=$S CHROMIUM=/usr/bin/chromium WC_GMCP=1 MUDLET=$S/mudlet-dl/squashfs-root/AppRun WC_XKEYS=$S/xkeys WC_XFIT=$S/xfit WC_XGEOM=3440x2080 WC_KEYS=wtype
state(){ echo "# $(date +%T) locked=$(loginctl show-session $(loginctl | awk '/ole/{print $1; exit}') -p LockedHint --value) dpms=$(hyprctl monitors | awk '/dpmsStatus/{print $2}') ws=$(hyprctl activeworkspace | head -1 | cut -d' ' -f2) bat=$(cat /sys/class/power_supply/BAT*/status)" >> $OUT; }
run(){ local label=$1; shift; state; echo "## $label" >> $OUT
  WC_DUMP="$S/r4/$(echo "$label" | tr ' /' '__').json" timeout 600 node $B "$@" 2>&1 | grep -vE "message handled|damage:" | sed 's/   log:.*//' | cut -c1-400 >> $OUT
  rm -rf $S/commit-bench-*; pkill -f "[X]wayland :77"; sleep 4; }
cfg(){ P='{}'; case $1 in
  kitty) M=kitty;; mudlet) M=mudlet;; firefox) M=firefox;; chromium) M=chromium;;
  firefox0) M=firefox; P='{"layout.frame_rate":0}';;
  firefoxP) M=firefox; P='{"dom.send_after_paint_to_content":true}';;
  firefox0P) M=firefox; P='{"layout.frame_rate":0,"dom.send_after_paint_to_content":true}';;
esac; }
go(){ local pre=$1 c=$2 n=$3; shift 3; cfg $c
  ( export WC_PREFS="$P"; for kv in "$@"; do export "$kv"; done; run "$pre $c" $M $n 0 15 ) }
ALL="kitty mudlet firefox firefox0 chromium"
hyprctl dispatch 'hl.dsp.focus({ workspace = 9 })' >/dev/null; brightnessctl -s set 10 >/dev/null 2>&1
echo "# r4 start (TRIAL: output flush in the message task, dev build) $(date)  $(firefox --version) / $(chromium --version) / $(kitty --version | cut -c1-12) / Mudlet 5.1.2 / wtype keys (XTEST for Mudlet) / text only (Char.Vitals, no Room.Info) unless 'map'; MozAfterPaint on window" > $OUT
export WC_URL=http://localhost:5412/
Q='localStorage.setItem("wc-flush-trial","task"); window.__wc.settings.update({appearance:{cursorBlink:false},weather:{enabled:false}})'
W='localStorage.setItem("wc-flush-trial","task")'
N=120
export WC_URL=http://localhost:5413/ WC_GMCP=vitals
for c in firefox firefox0 chromium; do go "TQ trial quiet text unprompted" $c $N "WC_SETUP=$Q"; done
for c in firefox firefox0 chromium; do go "TQ trial quiet text cmd" $c $N WC_LOOP=1 WC_DELAY=45 WC_JITTER=15 "WC_SETUP=$Q"; done
export WC_GMCP=1
for c in firefox firefox0; do go "TM trial quiet map unprompted" $c $N "WC_SETUP=$Q"; done
state; echo "# r4 end $(date)" >> $OUT
brightnessctl -r >/dev/null 2>&1; hyprctl dispatch 'hl.dsp.focus({ workspace = 1 })' >/dev/null
pkill -f "[v]ite preview --outDir"; pkill -f "[v]ite --port 5413"; pkill -f "[-]-who=wcbench-r4"; true
