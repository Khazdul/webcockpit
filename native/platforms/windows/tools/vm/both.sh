#!/bin/bash
# both.sh <folder> [arguments of programs.mjs, as --only shire]: every program and picture of the sky and the scenery on Linux, then on Direct3D in the virtual machine, and laid beside
# each other: <folder>/windows/report.txt and beside.jpg. It starts the machine if it is not up, and stops what it started. Some 15 minutes.
here=$(cd "$(dirname "$0")" && pwd) out=$(realpath -m "$1"); shift; mkdir -p "$out"
up() { timeout 20 node "$here/vm.mjs" run - <<< 'exit 0' > /dev/null 2>&1; }
if ! up; then
  node "$here/vm.mjs" start > "$out/machine.log" 2>&1 & vm=$!
  trap 'node "$here/vm.mjs" stop; wait $vm' EXIT
  for _ in $(seq 60); do sleep 3; grep -q 'Windows is up' "$out/machine.log" && break; done
fi
node "$here/programs.mjs" "$out/linux" "$@" > "$out/linux.log" || { echo "Linux itself is not well:"; tail -30 "$out/linux.log"; }
node "$here/programs.mjs" "$out/windows" --windows --beside "$out/linux" "$@"
