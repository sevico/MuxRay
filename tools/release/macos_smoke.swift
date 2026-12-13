// Exercise the executable inside the extracted, signed bundle on a native macOS runner.
// Read only window geometry for this child. No screenshots or Accessibility access.
import AppKit
import CoreGraphics

func visibleWindow(for pid: pid_t) -> Bool {
    let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements],
                                             kCGNullWindowID) as? [[String: Any]] ?? []
    return windows.contains { window in
        guard window[kCGWindowOwnerPID as String] as? pid_t == pid,
              window[kCGWindowLayer as String] as? Int == 0,
              let bounds = window[kCGWindowBounds as String] as? [String: NSNumber],
              let width = bounds["Width"], let height = bounds["Height"] else { return false }
        return width.intValue >= 800 && height.intValue >= 500
    }
}

func wait(seconds: TimeInterval, until condition: () -> Bool) -> Bool {
    let deadline = ProcessInfo.processInfo.systemUptime + seconds
    repeat {
        if condition() { return true }
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.2))
    } while ProcessInfo.processInfo.systemUptime < deadline
    return condition()
}

func smoke(_ url: URL) throws {
    guard let bundle = Bundle(url: url), bundle.bundleIdentifier == "com.sevico.muxray",
          let executable = bundle.executableURL else { throw Failure.invalidBundle }
    let child = Process()
    child.executableURL = executable
    try child.run()
    defer { if child.isRunning { child.terminate() } }
    let pid = child.processIdentifier
    guard wait(seconds: 30, until: { !child.isRunning || visibleWindow(for: pid) }),
          child.isRunning,
          let app = NSRunningApplication(processIdentifier: pid),
          app.bundleIdentifier == bundle.bundleIdentifier else { throw Failure.noWindow }
    // A transient window followed immediately by a crash is not a successful launch.
    RunLoop.current.run(until: Date(timeIntervalSinceNow: 2))
    guard child.isRunning, visibleWindow(for: pid) else { throw Failure.lostWindow }
    guard app.terminate(), wait(seconds: 15, until: { !child.isRunning }),
          child.terminationReason == .exit, child.terminationStatus == 0 else { throw Failure.uncleanExit }
    print("MuxRay.app opened a visible window and exited with status 0")
}

enum Failure: Error { case invalidBundle, noWindow, lostWindow, uncleanExit }
do {
    guard CommandLine.arguments.count == 2 else { throw Failure.invalidBundle }
    try smoke(URL(fileURLWithPath: CommandLine.arguments[1]))
} catch {
    print("macOS desktop smoke failed: \(error)")
    exit(1)
}
