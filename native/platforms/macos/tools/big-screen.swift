// The screen at its largest (at least 1200x900 for the scenes): GitHub's Mac starts at
// 1024x768, and a window is no larger than its screen.   swift big-screen.swift
import CoreGraphics
import Foundation
let d = CGMainDisplayID()
let all = [kCGDisplayShowDuplicateLowResolutionModes: true] as CFDictionary
let modes = (CGDisplayCopyAllDisplayModes(d, all) as! [CGDisplayMode]).filter { $0.pixelWidth == $0.width }
print("now \(CGDisplayPixelsWide(d))x\(CGDisplayPixelsHigh(d)); can be", modes.map { "\($0.width)x\($0.height)" }.joined(separator: " "))
guard let best = modes.filter({ $0.width >= 1200 && $0.height >= 900 }).min(by: { $0.width * $0.height < $1.width * $1.height }) else {
    print("none is large enough")
    exit(1)
}
var c: CGDisplayConfigRef?
CGBeginDisplayConfiguration(&c)
CGConfigureDisplayWithDisplayMode(c, d, best, nil)
let e = CGCompleteDisplayConfiguration(c, .forSession)
print("set \(best.width)x\(best.height): \(e == .success ? "done" : "error \(e.rawValue)")")
exit(e == .success ? 0 : 1)
