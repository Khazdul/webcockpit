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
# Ours (../CLAUDE.md): ANGLE took a context's work for sent, and for done, when a later begun one of another context was. So
# the map's smaller pictures were made of a tile not drawn yet, and it was missing for good. Each command buffer now speaks for
# itself; and a wait for a picture to be read back is for that picture's work only, not for what another thread has begun and
# cannot send off. Google's newest had both, 2026-12-23. tools/angle tries the first, tools/update.mjs meets the second.
git checkout -q -- . && git apply <<'PATCH'
--- a/src/libANGLE/renderer/metal/mtl_command_buffer.h
+++ b/src/libANGLE/renderer/metal/mtl_command_buffer.h
@@ -141,11 +141,14 @@
     {
         angle::ObjCPtr<id<MTLCommandBuffer>> buffer;
         uint64_t serial;
+        bool committed;
     };
+    // Those not completed yet, in the order they were begun.
     std::deque<CmdBufferQueueEntry> mMetalCmdBuffers;
+    const CmdBufferQueueEntry *findUnfinished(uint64_t serial) const;
+    bool isSerialUncommitted(uint64_t serial) const;
 
     uint64_t mQueueSerialCounter = 1;
-    AtomicSerial mCommittedBufferSerial;
     AtomicSerial mScheduledBufferSerial;
     AtomicSerial mCompletedBufferSerial;
     uint64_t mRenderEncoderCounter = 1;
--- a/src/libANGLE/renderer/metal/mtl_command_buffer.mm
+++ b/src/libANGLE/renderer/metal/mtl_command_buffer.mm
@@ -535,25 +535,19 @@
 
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
-
-        mLock.lock();
+        return;
     }
-    mLock.unlock();
 
-    // This can happen if the resource is read then write in the same command buffer.
-    // So it is the responsitibily of outer code to ensure the command buffer is commit before
-    // the resource can be read or written again
-    ASSERT(!isResourceBeingUsedByGPU(resource));
+    // Wait for the resource's own command buffer only, and only when it is committed. Another one may
+    // be another context's, and that context may need the lock this thread holds to commit it.
+    const uint64_t serial = resource->getCommandBufferQueueSerial();
+    std::unique_lock<std::mutex> lk(mLock);
+    mCompletedBufferSerialCv.wait(lk, [&]() {
+        const CmdBufferQueueEntry *entry = findUnfinished(serial);
+        return !entry || !entry->committed;
+    });
 }
 
 bool CommandQueue::isResourceBeingUsedByGPU(const Resource *resource) const
@@ -573,7 +567,7 @@
         return false;
     }
 
-    return mCommittedBufferSerial.load() < resource->getCommandBufferQueueSerial();
+    return isSerialUncommitted(resource->getCommandBufferQueueSerial());
 }
 
 bool CommandQueue::resourceHasPendingRenderWorks(const Resource *resource) const
@@ -583,25 +577,52 @@
         return false;
     }
 
-    return mCommittedBufferSerial.load() < resource->getLastRenderEncoderSerial();
+    return isSerialUncommitted(resource->getLastRenderEncoderSerial());
+}
+
+bool CommandQueue::isSerialUncommitted(uint64_t serial) const
+{
+    std::lock_guard<std::mutex> lg(mLock);
+    const CmdBufferQueueEntry *entry = findUnfinished(serial);
+    return entry && !entry->committed;
 }
 
 bool CommandQueue::isSerialCompleted(uint64_t serial) const
 {
-    return mCompletedBufferSerial.load() >= serial;
+    // Contexts begin command buffers in one order and commit them in another: that a later one is
+    // completed says nothing of this one.
+    if (mCompletedBufferSerial.load() >= serial)
+    {
+        return true;
+    }
+    std::lock_guard<std::mutex> lg(mLock);
+    return !findUnfinished(serial);
+}
+
+// Private. Under the cover of mLock.
+const CommandQueue::CmdBufferQueueEntry *CommandQueue::findUnfinished(uint64_t serial) const
+{
+    for (const CmdBufferQueueEntry &entry : mMetalCmdBuffers)
+    {
+        if (entry.serial == serial)
+        {
+            return &entry;
+        }
+    }
+    return nullptr;
 }
 
 bool CommandQueue::waitUntilSerialCompleted(uint64_t serial, uint64_t timeoutNs) const
 {
     std::unique_lock<std::mutex> lk(mLock);
-    if (isSerialCompleted(serial))
+    if (!findUnfinished(serial))
     {
         return true;
     }
 
     if (timeoutNs == 0 ||
         !mCompletedBufferSerialCv.wait_for(lk, std::chrono::nanoseconds(timeoutNs),
-                                           [&]() { return isSerialCompleted(serial); }))
+                                           [&]() { return !findUnfinished(serial); }))
     {
         return false;
     }
@@ -640,7 +661,7 @@
         uint64_t serial           = mQueueSerialCounter++;
         uint64_t timeElapsedEntry = mActiveTimeElapsedId;
 
-        mMetalCmdBuffers.push_back({metalCmdBuffer, serial});
+        mMetalCmdBuffers.push_back({metalCmdBuffer, serial, false});
 
         ANGLE_MTL_LOG("Created MTLCommandBuffer %llu:%p", serial, metalCmdBuffer.get());
 
@@ -669,7 +690,14 @@
 {
     ANGLE_MTL_LOG("Committed MTLCommandBuffer %llu:%p", serial, buf);
 
-    mCommittedBufferSerial.storeMaxValue(serial);
+    std::lock_guard<std::mutex> lg(mLock);
+    for (CmdBufferQueueEntry &entry : mMetalCmdBuffers)
+    {
+        if (entry.serial == serial)
+        {
+            entry.committed = true;
+        }
+    }
 }
 
 void CommandQueue::onCommandBufferScheduled(uint64_t serial)
@@ -713,23 +741,19 @@
         recordCommandBufferTimeElapsed(lg, timeElapsedEntry, [buf GPUEndTime] - [buf GPUStartTime]);
     }
 
-    if (mCompletedBufferSerial.load() >= serial)
-    {
-        // Already handled.
-        return;
-    }
-
-    while (!mMetalCmdBuffers.empty() && mMetalCmdBuffers.front().serial <= serial)
+    // This one only: those begun before it may be other contexts', and not even committed.
+    for (auto it = mMetalCmdBuffers.begin(); it != mMetalCmdBuffers.end(); ++it)
     {
-        CmdBufferQueueEntry metalBufferEntry = mMetalCmdBuffers.front();
-        ANGLE_UNUSED_VARIABLE(metalBufferEntry);
-        ANGLE_MTL_LOG("Popped MTLCommandBuffer %llu:%p", metalBufferEntry.serial,
-                      metalBufferEntry.buffer.get());
-
-        mMetalCmdBuffers.pop_front();
+        if (it->serial == serial)
+        {
+            mMetalCmdBuffers.erase(it);
+            break;
+        }
     }
 
-    mCompletedBufferSerial.storeMaxValue(serial);
+    // All up to here are completed.
+    mCompletedBufferSerial.storeMaxValue(
+        (mMetalCmdBuffers.empty() ? mQueueSerialCounter : mMetalCmdBuffers.front().serial) - 1);
     mCompletedBufferSerialCv.notify_all();
 }
 
PATCH
python3 scripts/bootstrap.py
gclient sync --no-history --shallow --jobs 16
# (Metal only; the release's program, not Chromium's "official" one, which wants its profiles.)
gn gen out/r --args="target_os=\"mac\" target_cpu=\"$cpu\" is_debug=false is_component_build=false symbol_level=0 mac_deployment_target=\"12.0\" angle_enable_vulkan=false angle_enable_gl=false angle_enable_null=false angle_enable_wgpu=false angle_enable_cl=false angle_build_tests=false"
ninja -C out/r libEGL libGLESv2
cp out/r/libEGL.dylib out/r/libGLESv2.dylib LICENSE "$out"
ls -la "$out"; file "$out"/*.dylib
otool -L "$out"/*.dylib
