# Sourced by checks with real keys: a Hyprland inside a window on hidden
# workspace 8, with a clipboard of its own, and fake-login.mjs on $port.
# Gives $bin, $t (a folder that goes at the end), $n (its name for hyprctl).
# MORE: more of its config, ending with a comma. Needs wtype, wl-clipboard and xkbcli.
bin=${APP:-$PWD/app/target/release/mumecockpit} t=$(mktemp -d) run=$XDG_RUNTIME_DIR/hypr port=$((20000 + RANDOM % 20000))
echo 'hl.config({ misc = { disable_hyprland_logo = true, disable_splash_rendering = true }, animations = { enabled = false },'"$MORE"' xwayland = { enabled = false } }) hl.monitor({ output = "", mode = "preferred", position = "auto", scale = 1 })' > "$t/hyprland.lua"
before=" $(ls "$run" | tr '\n' ' ') " n=
hyprctl dispatch "hl.dsp.exec_cmd(\"env -u HYPRLAND_INSTANCE_SIGNATURE Hyprland --config $t/hyprland.lua > $t/log 2>&1\", { workspace = \"8 silent\", float = true, size = \"1400 900\" })" > /dev/null
for _ in $(seq 50); do
  sleep 0.1
  for d in $(ls "$run"); do [[ $before == *" $d "* ]] || { [ -s "$run/$d/hyprland.lock" ] && grep -qF "$t/" "/proc/$(head -1 "$run/$d/hyprland.lock")/cmdline" 2> /dev/null && n=$d; }; done
  [ -n "$n" ] && break
done
# (Another check's may start at the same time: ours has our config.)
# Never go on without the inner one: the commands below would reach the owner's.
[ -n "$n" ] && [ "$n" != "$HYPRLAND_INSTANCE_SIGNATURE" ] || { echo "no nested compositor"; exit 1; }
inner=$(head -1 "$run/$n/hyprland.lock"); export WAYLAND_DISPLAY; WAYLAND_DISPLAY=$(sed -n 2p "$run/$n/hyprland.lock")
sleep 1
node tools/fake-login.mjs $port ${SECS:-90} > "$t/server.log" & srv=$!
trap 'kill $app $srv 2>/dev/null; kill $inner; rm -rf "$t"' EXIT
wins() { hyprctl -i "$n" clients -j | python3 -c "
import json,sys
for c in json.load(sys.stdin):
    if 'mume' in c['class']: print(c['address'], c['class'])"; }
at() { wins | awk -v c="$1" '$2==c{print $1}'; }
to() { local a; a=$(at "$2"); case $a in 0x*) hyprctl -i "$n" dispatch "hl.dsp.$1({ window = \"address:$a\" })" > /dev/null; sleep 0.7;; *) echo "FAIL no window $2"; exit 1;; esac; }
say() { wtype "$1"; sleep 0.1; wtype -k Return; sleep "${2:-0.8}"; }
want() { [ "$(wins | grep -c comm)" = "$2" ] && echo "ok   $1" || { echo "FAIL $1"; bad=1; }; }
se() { python3 platforms/linux/tools/keyboard.py se "$@"; sleep 0.8; }
got() { grep -qxF "< \"$2\"" "$t/server.log" && echo "ok   $1" || { echo "FAIL $1"; bad=1; }; }
