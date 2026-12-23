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
# Ours: a wait for a picture to be read back waited for every context's work, also what another thread had begun and could not
# send off, for the waiting one held the lock: neither went on (../CLAUDE.md). Google's newest had it too, 2026-12-23.
git checkout -q -- . && git apply <<'PATCH'
--- a/src/libANGLE/renderer/metal/mtl_command_buffer.mm
+++ b/src/libANGLE/renderer/metal/mtl_command_buffer.mm
@@ -535,20 +535,16 @@ void CommandQueue::ensureResourceReadyForCPU(const ResourceRef &resource)
 
 void CommandQueue::ensureResourceReadyForCPU(Resource *resource)
 {
-    mLock.lock();
-    while (isResourceBeingUsedByGPU(resource) && !mMetalCmdBuffers.empty())
+    if (!resource)
     {
-        CmdBufferQueueEntry metalBufferEntry = mMetalCmdBuffers.front();
-        mMetalCmdBuffers.pop_front();
-        mLock.unlock();
-
-        ANGLE_MTL_LOG("Waiting for MTLCommandBuffer %llu:%p", metalBufferEntry.serial,
-                      metalBufferEntry.buffer.get());
-        [metalBufferEntry.buffer waitUntilCompleted];
+        return;
+    }
 
-        mLock.lock();
+    // Wait for the resource's own command buffer only. Those begun before it may be another
+    // context's and not committed yet, and that context may need the lock this thread holds.
+    while (!waitUntilSerialCompleted(resource->getCommandBufferQueueSerial(), 1000000000))
+    {
     }
-    mLock.unlock();
 
     // This can happen if the resource is read then write in the same command buffer.
     // So it is the responsitibily of outer code to ensure the command buffer is commit before
PATCH
python3 scripts/bootstrap.py
gclient sync --no-history --shallow --jobs 16
# (Metal only; the release's program, not Chromium's "official" one, which wants its profiles.)
gn gen out/r --args="target_os=\"mac\" target_cpu=\"$cpu\" is_debug=false is_component_build=false symbol_level=0 mac_deployment_target=\"12.0\" angle_enable_vulkan=false angle_enable_gl=false angle_enable_null=false angle_enable_wgpu=false angle_enable_cl=false angle_build_tests=false"
ninja -C out/r libEGL libGLESv2
cp out/r/libEGL.dylib out/r/libGLESv2.dylib LICENSE "$out"
ls -la "$out"; file "$out"/*.dylib
otool -L "$out"/*.dylib
