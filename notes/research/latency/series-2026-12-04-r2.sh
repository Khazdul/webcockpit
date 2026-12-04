#!/bin/bash
# Round 2 after the method review. Results: $S/r2.txt, dumps and logs in $S/r2/
S=/tmp/claude-1000/s/233577194273/scratchpad
cd /home/ole/proj/webcockpit
OUT=$S/r2.txt
B=notes/research/latency/commit-bench.mjs
(nohup systemd-inhibit --what=idle:sleep --who=wcbench-r2 --why="measurements" sleep 9000 >/dev/null 2>&1 &)
(nohup npx vite preview --outDir $S/dist --port 5412 --strictPort > $S/preview.log 2>&1 &)
(nohup npx vite --port 5413 --strictPort > $S/dev.log 2>&1 &)
sleep 6
export WC_TMP=$S CHROMIUM=/usr/bin/chromium WC_GMCP=1 MUDLET=$S/mudlet-dl/squashfs-root/AppRun WC_XKEYS=$S/xkeys WC_XFIT=$S/xfit WC_XGEOM=3440x2080 WC_KEYS=wtype
state(){ echo "# $(date +%T) locked=$(loginctl show-session $(loginctl | awk '/ole/{print $1; exit}') -p LockedHint --value) dpms=$(hyprctl monitors | awk '/dpmsStatus/{print $2}') ws=$(hyprctl activeworkspace | head -1 | cut -d' ' -f2) bat=$(cat /sys/class/power_supply/BAT*/status)" >> $OUT; }
run(){ local label=$1; shift; state; echo "## $label" >> $OUT
  WC_DUMP="$S/r2/$(echo "$label" | tr ' /' '__').json" timeout 600 node $B "$@" 2>&1 | grep -vE "message handled|damage:" | sed 's/   log:.*//' | cut -c1-400 >> $OUT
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
echo "# r2 start $(date)  $(firefox --version) / $(chromium --version) / $(kitty --version | cut -c1-12) / Mudlet 5.1.2 / wtype keys (XTEST for Mudlet) / jittered delay 45±15" > $OUT
export WC_URL=http://localhost:5412/
# 1. tt++'s tick: kitty at fixed delays
for d in 36 38 40 42 44 46 48 50; do go "T fixed$d" kitty 80 WC_LOOP=1 WC_DELAY=$d; done
# 2. command with a jittered delay, two rounds in random order
for r in 1 2; do for c in $(shuf -e $ALL); do go "J$r cmd" $c 200 WC_LOOP=1 WC_DELAY=45 WC_JITTER=15; done; done
# 3. unprompted
for c in $(shuf -e $ALL); do go "U unprompted" $c 200; done
# 4. after a quiet spell: 50 sends, then ten spells of 20 s
for c in $(shuf -e $ALL); do go "P pause" $c 60 WC_PAUSE=20 WC_SPELLS=10; done
# 5. which commit holds the text: paint events and damage, default and quiet
go "V cmd" firefoxP 200 WC_LOOP=1 WC_DELAY=45 WC_JITTER=15
go "V cmd" firefox0P 200 WC_LOOP=1 WC_DELAY=45 WC_JITTER=15
export WC_URL=http://localhost:5413/
Q='window.__wc.settings.update({appearance:{cursorBlink:false},weather:{enabled:false}})'
for c in firefoxP firefox0P chromium; do go "VQ quiet cmd" $c 200 WC_LOOP=1 WC_DELAY=45 WC_JITTER=15 "WC_SETUP=$Q"; done
# 6. cost: Firefox against frame_rate 0, A B A B, 100 s of unprompted text then 100 s at rest; default and quiet
export WC_URL=http://localhost:5412/
for r in 1 2; do for c in firefox firefox0; do go "C$r cost" $c 220 WC_IDLE=100; done; done
go "C cost" kitty 220 WC_IDLE=100
go "C cost" chromium 220 WC_IDLE=100
export WC_URL=http://localhost:5413/
for c in firefox firefox0; do go "CQ cost quiet" $c 220 WC_IDLE=100 "WC_SETUP=$Q"; done
state; echo "# r2 end $(date)" >> $OUT
brightnessctl -r >/dev/null 2>&1; hyprctl dispatch 'hl.dsp.focus({ workspace = 1 })' >/dev/null
pkill -f "[v]ite preview --outDir"; pkill -f "[v]ite --port 5413"; pkill -f "[-]-who=wcbench-r2"; true
