import AVFoundation
import Capacitor
import UIKit
import WebKit

/**
 The check-in camera for the iPhone app: a native camera picture behind the web view, with the
 check-in filters drawn live and baked into the recording. The web app draws the controls on top.
 */
@objc(PactaraCameraPlugin)
public class PactaraCameraPlugin: CAPPlugin, CAPBridgedPlugin, CameraEngineDelegate {
    public let identifier = "PactaraCameraPlugin"
    public let jsName = "PactaraCamera"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "flip", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setFilter", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getFilterPreviews", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startRecording", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopRecording", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readFile", returnType: CAPPluginReturnPromise)
    ]

    private var engine: CameraEngine?
    private var active = false
    private var savedOpaque = true
    private var savedBackground: UIColor?
    private var savedScrollBackground: UIColor?
    private var savedUnderPage: UIColor?
    private var loadingObservation: NSKeyValueObservation?

    @objc func isAvailable(_ call: CAPPluginCall) {
        let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front) ?? AVCaptureDevice.default(for: .video)
        call.resolve(["available": camera != nil])
    }

    @objc func start(_ call: CAPPluginCall) {
        let facing: AVCaptureDevice.Position = call.getString("facing") == "back" ? .back : .front
        DispatchQueue.main.async {
            let engine = self.engine ?? CameraEngine()
            engine.delegate = self
            self.engine = engine
            engine.start(facing: facing) { result in
                DispatchQueue.main.async {
                    switch result {
                    case .success(let started):
                        guard self.showPreview(engine) else {
                            engine.stop()
                            call.reject("The camera could not be shown.", "unavailable")
                            return
                        }
                        call.resolve(["facing": started.facing, "audio": started.audio])
                    case .failure(let failure):
                        self.hidePreview()
                        call.reject(failure.message, failure.code)
                    }
                }
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.tearDown()
            call.resolve()
        }
    }

    @objc func flip(_ call: CAPPluginCall) {
        guard let engine = engine, active else {
            call.reject("The camera is not running.", "unavailable")
            return
        }
        engine.flip { result in
            switch result {
            case .success(let started): call.resolve(["facing": started.facing])
            case .failure(let failure): call.reject(failure.message, failure.code)
            }
        }
    }

    @objc func setFilter(_ call: CAPPluginCall) {
        let look = CameraLook(rawValue: call.getString("look") ?? "none") ?? .none
        var color = call.getString("color") ?? ""
        if color.isEmpty { color = look == .inset ? FilterRules.cream : FilterRules.fallbackColor }
        engine?.setFilter(FilterSettings(look: look, word: call.getString("word") ?? "", color: color))
        call.resolve()
    }

    @objc func getFilterPreviews(_ call: CAPPluginCall) {
        guard let engine = engine, active else {
            call.reject("The camera is not running.", "unavailable")
            return
        }
        let color = call.getString("color") ?? FilterRules.fallbackColor
        let inset = call.getString("insetColor") ?? color
        let shape: CameraEngine.PreviewShape = call.getString("shape") == "tall" ? .tall : .round
        engine.filterPreviews(word: call.getString("word") ?? "", color: color, insetColor: inset, shape: shape) { result in
            switch result {
            case .success(let previews): call.resolve(["previews": previews])
            case .failure(let failure): call.reject(failure.message, failure.code)
            }
        }
    }

    /// Only files this app wrote to its temporary folder may cross the bridge.
    private func temporaryFileURL(_ path: String) -> URL? {
        let parsed = path.hasPrefix("file://") ? URL(string: path) : URL(fileURLWithPath: path)
        guard let file = parsed?.standardizedFileURL.resolvingSymlinksInPath(), file.isFileURL else { return nil }
        let root = FileManager.default.temporaryDirectory.standardizedFileURL.resolvingSymlinksInPath().path
        let prefix = root.hasSuffix("/") ? root : root + "/"
        return file.path.hasPrefix(prefix) ? file : nil
    }

    /// Hands the recorded clip to the page in base64 pieces, because the page is loaded from the
    /// remote site and cannot open local file addresses. Deletes the file after the last piece.
    @objc func readFile(_ call: CAPPluginCall) {
        guard let path = call.getString("path"), let url = temporaryFileURL(path) else {
            call.reject("File unavailable", "unavailable"); return
        }
        let offset = max(0, call.getInt("offset") ?? 0)
        let length = min(2 * 1024 * 1024, max(1, call.getInt("length") ?? 1024 * 1024))
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let attributes = try FileManager.default.attributesOfItem(atPath: url.path)
                let size = (attributes[.size] as? NSNumber)?.intValue ?? 0
                let handle = try FileHandle(forReadingFrom: url)
                defer { try? handle.close() }
                try handle.seek(toOffset: UInt64(offset))
                let data = try handle.read(upToCount: length) ?? Data()
                let done = offset + data.count >= size
                if done { try? FileManager.default.removeItem(at: url) }
                call.resolve(["data": data.base64EncodedString(), "size": size, "done": done])
            } catch { call.reject("Could not read file", "runtime", error) }
        }
    }

    @objc func startRecording(_ call: CAPPluginCall) {
        guard let engine = engine, active else {
            call.reject("The camera is not running.", "unavailable")
            return
        }
        let seconds = call.getDouble("maxSeconds") ?? 5
        let bitrate = call.getInt("bitrate") ?? 10_000_000
        let hevc = call.getString("codec") == "hevc"
        engine.startRecording(maxSeconds: seconds, bitrate: bitrate, hevc: hevc) { result in
            switch result {
            case .success: call.resolve()
            case .failure(let failure): call.reject(failure.message, failure.code)
            }
        }
    }

    @objc func stopRecording(_ call: CAPPluginCall) {
        guard let engine = engine else {
            call.reject("The camera is not running.", "unavailable")
            return
        }
        engine.stopRecording { result in
            switch result {
            case .success(let recording):
                let webPath = self.bridge?.portablePath(fromLocalURL: recording.url)?.absoluteString ?? recording.url.absoluteString
                call.resolve([
                    "path": recording.url.absoluteString,
                    "webPath": webPath,
                    "duration": recording.duration,
                    "width": recording.width,
                    "height": recording.height,
                    "mimeType": recording.mimeType
                ])
            case .failure(let failure):
                call.reject(failure.message, failure.code)
            }
        }
    }

    // MARK: - The picture behind the web view

    /// Puts the camera picture behind the web view and makes the web view see-through. Main thread.
    private func showPreview(_ engine: CameraEngine) -> Bool {
        guard let webView = bridge?.webView, let host = webView.superview else { return false }
        if !active {
            savedOpaque = webView.isOpaque
            savedBackground = webView.backgroundColor
            savedScrollBackground = webView.scrollView.backgroundColor
            savedUnderPage = webView.underPageBackgroundColor
            // A full page load (not a screen change inside the app) must never leave the web view see-through.
            loadingObservation = webView.observe(\.isLoading, options: [.new]) { [weak self] _, change in
                if change.newValue == true {
                    DispatchQueue.main.async { self?.tearDown() }
                }
            }
        }
        let preview = engine.previewView
        preview.frame = host.bounds
        preview.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        if preview.superview !== host {
            preview.removeFromSuperview()
            host.insertSubview(preview, belowSubview: webView)
        }
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.underPageBackgroundColor = .clear
        engine.setPreviewSize(host.bounds.size)
        active = true
        return true
    }

    /// Takes the camera picture away and makes the web view solid again. Main thread.
    private func hidePreview() {
        loadingObservation?.invalidate()
        loadingObservation = nil
        engine?.previewView.removeFromSuperview()
        guard active, let webView = bridge?.webView else {
            active = false
            return
        }
        webView.isOpaque = savedOpaque
        webView.backgroundColor = savedBackground
        webView.scrollView.backgroundColor = savedScrollBackground
        webView.underPageBackgroundColor = savedUnderPage
        active = false
    }

    private func tearDown() {
        engine?.stop()
        hidePreview()
    }

    // MARK: - CameraEngineDelegate

    func cameraEngine(_ engine: CameraEngine, recordingProgress elapsed: Double, finished: Bool) {
        notifyListeners("recordingProgress", data: ["elapsed": elapsed, "finished": finished])
    }

    func cameraEngine(_ engine: CameraEngine, failed message: String, code: String) {
        notifyListeners("error", data: ["message": message, "code": code])
    }
}
