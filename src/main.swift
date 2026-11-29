import AppKit
import WebKit

if CommandLine.arguments.contains("--calculate") {
    do {
        let request = try JSONDecoder().decode(Input.self, from: FileHandle.standardInput.readDataToEndOfFile())
        FileHandle.standardOutput.write(try JSONEncoder().encode(calculate(request)))
    } catch {
        FileHandle.standardError.write(Data(error.localizedDescription.utf8))
        exit(1)
    }
    exit(0)
}

final class Desktop: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply {
    var window: NSWindow?
    var webView: WKWebView?
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        do {
            if message.name == "study", let request = message.body as? [String:Any] { try workbook(request,completion:replyHandler); return }
            if message.name == "saveExport", let request = message.body as? [String:Any] { replyHandler(try saveExport(request),nil); return }
            if message.name == "print", let view = webView {
                let settings = NSPrintInfo.shared.copy() as! NSPrintInfo
                settings.horizontalPagination = .fit
                let operation = view.printOperation(with: settings)
                if let window = window { operation.runModal(for:window,delegate:nil,didRun:nil,contextInfo:nil) }
                replyHandler(true,nil); return
            }
            if message.name == "atlas", let term = message.body as? String { replyHandler(try searchAtlas(term), nil); return }
            let data = try JSONSerialization.data(withJSONObject: message.body)
            let chart = try calculate(JSONDecoder().decode(Input.self, from: data))
            replyHandler(try JSONSerialization.jsonObject(with: JSONEncoder().encode(chart)), nil)
        } catch { replyHandler(nil, error.localizedDescription) }
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "chart")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "atlas")
        for name in ["study","saveExport","print"] { config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: name) }
        let view = WKWebView(frame: .zero, configuration: config)
        webView = view
        guard let page = Bundle.main.url(forResource: "index", withExtension: "html") else { NSApp.terminate(nil); return }
        view.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        let frame = NSRect(x: 0, y: 0, width: 1080, height: 760)
        let win = NSWindow(contentRect: frame, styleMask: [.titled, .closable, .miniaturizable, .resizable],
                           backing: .buffered, defer: false)
        win.title = "Nakshavell"
        win.minSize = NSSize(width: 710, height: 540)
        win.contentView = view
        win.center()
        win.setFrameAutosaveName("JyotishDesk")
        win.makeKeyAndOrderFront(nil)
        window = win
        let menu = NSMenu()
        let appItem = NSMenuItem()
        menu.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "Quit Nakshavell", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        let edit = NSMenuItem()
        menu.addItem(edit)
        let editMenu = NSMenu(title: "Edit")
        for (name, key, action) in [("Undo","z","undo:"),("Cut","x","cut:"),("Copy","c","copy:"),("Paste","v","paste:"),("Select All","a","selectAll:")] {
            editMenu.addItem(withTitle: name, action: Selector(action), keyEquivalent: key)
        }
        edit.submenu = editMenu
        NSApp.mainMenu = menu
        NSApp.activate(ignoringOtherApps: true)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}
let app = NSApplication.shared
let desktop = Desktop()
app.setActivationPolicy(.regular)
app.delegate = desktop
app.run()
