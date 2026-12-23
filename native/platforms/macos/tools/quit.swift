// Asks a program to quit as the Dock does, or as a logout does (with a reason): quit <plain|logout> <pid>
import AppKit
let pid = pid_t(CommandLine.arguments[2])!
if CommandLine.arguments[1] == "plain" {
    print("     asked:", NSRunningApplication(processIdentifier: pid)?.terminate() ?? false)
} else {
    let code = { (s: String) in s.utf8.reduce(UInt32(0)) { $0 << 8 | UInt32($1) } }
    let e = NSAppleEventDescriptor(eventClass: code("aevt"), eventID: code("quit"), targetDescriptor: NSAppleEventDescriptor(processIdentifier: pid),
                                   returnID: AEReturnID(kAutoGenerateReturnID), transactionID: AETransactionID(kAnyTransactionID))
    e.setAttribute(NSAppleEventDescriptor(enumCode: code("logo")), forKeyword: code("why?"))
    do { _ = try e.sendEvent(options: [.noReply], timeout: 5); print("     asked") } catch { print("     not asked:", error) }
}
