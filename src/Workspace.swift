import AppKit
import WebKit
import UniformTypeIdentifiers

func workbook(_ request: [String:Any], completion: @escaping (Any?,String?) -> Void) throws {
    let payload = try JSONSerialization.data(withJSONObject:request)
    let resources = Bundle.main.resourceURL!
    let python = resources.appendingPathComponent("python/bin/python3.11")
    DispatchQueue.global(qos:.userInitiated).async {
        let task = Process()
        let input = Pipe(), output = Pipe()
        task.executableURL = python
        task.arguments = ["-B", "-I", resources.appendingPathComponent("workbook.py").path]
        task.standardInput = input
        task.standardOutput = output
        task.standardError = FileHandle.nullDevice
        do {
            try task.run()
            try input.fileHandleForWriting.write(contentsOf:payload)
            try input.fileHandleForWriting.close()
            let bytes = output.fileHandleForReading.readDataToEndOfFile()
            task.waitUntilExit()
            let value = try JSONSerialization.jsonObject(with:bytes)
            if let error = (value as? [String:Any])?["error"] as? String { throw ChartError(error) }
            guard task.terminationStatus == 0 else { throw ChartError("The calculation did not finish.") }
            DispatchQueue.main.async { completion(value,nil) }
        } catch {
            DispatchQueue.main.async { completion(nil,error.localizedDescription) }
        }
    }
}

func saveExport(_ request: [String:Any]) throws -> Bool {
    let formats = ["json","png","xlsx"]
    guard let ext = request["format"] as? String, formats.contains(ext),
          let encoded = request["data"] as? String, let data = Data(base64Encoded:encoded) else {
        throw ChartError("The report could not be prepared.")
    }
    let panel = NSSavePanel()
    panel.nameFieldStringValue = ((request["name"] as? String) ?? "Jyotish chart") + "." + ext
    panel.allowedContentTypes = [UTType(filenameExtension:ext) ?? .data]
    guard panel.runModal() == .OK, let url = panel.url else { return false }
    try data.write(to:url,options:.atomic)
    return true
}
