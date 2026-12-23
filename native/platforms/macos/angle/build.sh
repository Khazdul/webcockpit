#!/bin/bash
# ANGLE (OpenGL ES 3 over Metal) from Google's own source: on a Mac with Xcode, at GitHub.
#   build.sh <arm64|x64> <folder for libEGL.dylib, libGLESv2.dylib and LICENSE>
# The revision is the one a stable Chromium was given out with (its DEPS, `angle_revision`).
# A new one: change it here, and look at the scenes.
set -euo pipefail
REVISION=2a315502958c6e7ec3027e57f3d9b395ffa37f2a # Chromium 156.0.8078.159
cpu=$1
mkdir -p "$2"; out=$(cd "$2" && pwd)
work=${ANGLE_WORK:-$(mktemp -d)}
mkdir -p "$work/angle"; cd "$work"
[ -d depot_tools ] || git clone -q --depth 1 https://chromium.googlesource.com/chromium/tools/depot_tools.git
export PATH="$work/depot_tools:$PATH" DEPOT_TOOLS_UPDATE=0 DEPOT_TOOLS_METRICS=0
(cd depot_tools && ./ensure_bootstrap)
cd angle
git init -q
git fetch -q --depth 1 https://chromium.googlesource.com/angle/angle.git "$REVISION"
git checkout -q FETCH_HEAD
python3 scripts/bootstrap.py
gclient sync --no-history --shallow --jobs 16
# (Metal only; the release's program, not Chromium's "official" one, which wants its profiles.)
gn gen out/r --args="target_os=\"mac\" target_cpu=\"$cpu\" is_debug=false is_component_build=false symbol_level=0 mac_deployment_target=\"12.0\" angle_enable_vulkan=false angle_enable_gl=false angle_enable_null=false angle_enable_wgpu=false angle_enable_cl=false angle_build_tests=false"
ninja -C out/r libEGL libGLESv2
cp out/r/libEGL.dylib out/r/libGLESv2.dylib LICENSE "$out"
ls -la "$out"; file "$out"/*.dylib
otool -L "$out"/*.dylib
