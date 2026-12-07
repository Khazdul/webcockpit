#!/bin/bash
# The owner's MUME Cockpit (tt++ + Lua + tmux, /home/ole/MUME) as a bench client (stage 98, M42), READ-ONLY.
#
#   kitty ... cockpit-bench.sh            (commit-bench.mjs: WC_KITTY_CMD=<this file>, mode kitty)
#
# Cockpit writes into its own tree all the time ($HOME/MUME/bridge/runtime, logs/, data/runs, the profile on
# save, chmod +x at start), and every path in it is "$HOME/MUME/...". So it never runs from /home/ole/MUME:
# the tree is copied (rsync, .git left out) into a private HOME, $COCKPIT_DIR/home/MUME, fresh for every run,
# and Cockpit runs there with HOME pointing at it. Only the copy's startup.conf is changed: connection_mode
# custom, host 127.0.0.1, port WC_CLIENT_PORT (the bench's MMapper, 4703; commit-bench sets it) -- the
# owner's own "mmapper" mode is the same `#ses` to localhost, on MMapper's usual 4242.
# Everything else is the owner's: his profile (startup.conf profile=khazdul), his enabled scripts, the five
# panes he has on (status, timers, group, comm, ui), pty_coalesce.py in front of tt++, the ping monitor.
# Started as README/start.sh say, without the menu: `start.sh --no-menu` (tmux_start.sh, no prompt_toolkit
# launcher). The owner's desktop entry runs it in alacritty; here it runs in kitty, the tt++ rows' terminal,
# so the row differs from "tt++ in kitty" by Cockpit's pipeline only (tmux, the panes, Lua, the coalescer).
#
# tmux: a server of its own (TMUX_TMPDIR=$COCKPIT_DIR/tmux), never the owner's. On exit (kitty closed:
# SIGHUP) the server and everything in it is killed, and so is any process that carries this run's marker
# (WC_COCKPIT_RUN in its environment).
#
# COCKPIT_DUMP=<file>: for the inventory only (not for measured runs): 12 s after the bench's welcome line the
# game session writes all its lists (#write) to <file> (an extra ttpp/core file in the copy, one more action).
set -u
SRC=${COCKPIT_SRC:-/home/ole/MUME}
C=${COCKPIT_DIR:-$HOME/.cache/webcockpit-latency/s98/cockpit}
H=$C/home
PORT=${WC_CLIENT_PORT:-4703}
REAL_HOME=$HOME
mkdir -p "$H" "$C/tmux"
case "$H" in "$SRC"*) echo "cockpit-bench: the copy would be inside $SRC" >&2; exit 1;; esac

# The marker as a whole entry of the environment (not inside another variable, e.g. the bench's WC_CPU_MARK).
marked() { local e; for e in /proc/[0-9]*/environ; do grep -qzxF "WC_COCKPIT_RUN=$H" "$e" 2>/dev/null && echo "${e:6:-8}"; done; }
kill_marked() { local p; for p in $(marked); do [ "$p" = $$ ] || kill "$p" 2>/dev/null; done; }
cleanup() {
  trap - EXIT HUP TERM INT
  HOME=$H TMUX_TMPDIR=$C/tmux tmux kill-server 2>/dev/null
  kill_marked; sleep 0.5; kill_marked
}
# A server left by a run that died: gone before the copy is made again.
HOME=$H TMUX_TMPDIR=$C/tmux tmux kill-server 2>/dev/null
kill_marked

rsync -a --delete --exclude .git "$SRC/" "$H/MUME/" || { echo "cockpit-bench: copy failed" >&2; exit 1; }
CONF=$H/MUME/bridge/runtime/startup.conf
[ -f "$CONF" ] || cp "$H/MUME/bridge/launcher/templates/startup.conf" "$CONF"
sed -i -e '/^connection_mode=/d' -e '/^connection_host=/d' -e '/^connection_port=/d' "$CONF"
printf 'connection_mode=custom\nconnection_host=127.0.0.1\nconnection_port=%s\n' "$PORT" >> "$CONF"
if [ -n "${COCKPIT_DUMP:-}" ]; then
  # #write leaves out what is in a class: the core class (Lua's registrations) and the profile's are written apart.
  printf '#action {^Welcome to the bench.$} {#delay {12} {#write {%s}; #class {core} {write} {%s.core}; #class {$_profile} {write} {%s.profile}; #class {readability} {write} {%s.readability}}}\n' "$COCKPIT_DUMP" "$COCKPIT_DUMP" "$COCKPIT_DUMP" "$COCKPIT_DUMP" > "$H/MUME/ttpp/core/zz_bench_dump.tin"
fi

trap cleanup EXIT; trap 'exit 129' HUP; trap 'exit 143' TERM; trap 'exit 130' INT
export HOME=$H TMUX_TMPDIR=$C/tmux WC_COCKPIT_RUN=$H WC_REAL_HOME=$REAL_HOME
unset TMUX TMUX_PANE
cd "$H/MUME" || exit 1
# In the foreground (a background job would get /dev/null for stdin): the traps run when it ends.
bash "$H/MUME/start.sh" --no-menu
