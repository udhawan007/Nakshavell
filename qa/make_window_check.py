from pathlib import Path
import json
source=Path("src/main.swift").read_text()
source=source.replace("WKScriptMessageHandlerWithReply {","WKScriptMessageHandlerWithReply, WKNavigationDelegate {")
source=source.replace("webView = view","view.navigationDelegate = self\n        webView = view")
source=source.replace("let config = WKWebViewConfiguration()","let config = WKWebViewConfiguration()\n        config.websiteDataStore = .nonPersistent()")
source=source.replace("    func applicationShouldTerminateAfterLastWindowClosed",'''    func webView(_ view:WKWebView, didFinish navigation:WKNavigation!) {
        let script = try! String(contentsOfFile:CommandLine.arguments[1],encoding:.utf8)
        view.callAsyncJavaScript(script,arguments:[:],in:nil,in:.page){ result in
            switch result {
            case .success(let value): print(value);exit(0)
            case .failure(let error): print(error as NSError, (error as NSError).userInfo);exit(1)
            }
        }
    }
    func applicationShouldTerminateAfterLastWindowClosed''')
Path("build/qa/main.swift").write_text(source)
