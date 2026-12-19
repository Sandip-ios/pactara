import AVFoundation
import CoreImage
import Metal
import UIKit
import Vision

struct CameraFailure: Error {
    let code: String
    let message: String

    static let denied = CameraFailure(code: "denied", message: "Camera access is turned off for Pactara.")
    static let busy = CameraFailure(code: "busy", message: "The camera is already recording.")
    static let notRecording = CameraFailure(code: "not_recording", message: "Nothing is being recorded.")
    static func unavailable(_ message: String) -> CameraFailure { CameraFailure(code: "unavailable", message: message) }
    static func recording(_ message: String) -> CameraFailure { CameraFailure(code: "recording_failed", message: message) }
}

struct CameraStart {
    let facing: String
    let audio: Bool
}

struct RecordingResult {
    let url: URL
    let duration: Double
    let width: Int
    let height: Int
    let mimeType: String
}

protocol CameraEngineDelegate: AnyObject {
    func cameraEngine(_ engine: CameraEngine, recordingProgress elapsed: Double, finished: Bool)
    func cameraEngine(_ engine: CameraEngine, failed message: String, code: String)
}

/**
 The camera, the live filter and the recorder.

 Every frame goes: camera -> (person mask from Vision) -> Core Image on Metal -> one finished frame.
 That one frame is what the preview shows and what the recorder writes, so the clip is exactly what
 was on screen.
 */
final class CameraEngine: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, AVCaptureAudioDataOutputSampleBufferDelegate {
    weak var delegate: CameraEngineDelegate?
    /// Created on the main thread with the engine.
    let previewView: CameraPreviewView

    private let displayLayer: AVSampleBufferDisplayLayer
    private let session = AVCaptureSession()
    private let sessionQueue = DispatchQueue(label: "app.pactara.camera.session")
    private let captureQueue = DispatchQueue(label: "app.pactara.camera.capture", qos: .userInteractive)
    private let probeQueue = DispatchQueue(label: "app.pactara.camera.probe", qos: .utility)
    private let videoOutput = AVCaptureVideoDataOutput()
    private let audioOutput = AVCaptureAudioDataOutput()
    private let ciContext: CIContext

    // Session queue.
    private var videoInput: AVCaptureDeviceInput?
    private var outputsAdded = false
    private var hasAudio = false
    private var position: AVCaptureDevice.Position = .front

    // Shared between threads.
    private let lock = NSLock()
    private var sharedSettings = FilterSettings()
    private var sharedPreviewSize = CGSize.zero

    // Capture queue: the filter.
    private let balancedRequest = VNGeneratePersonSegmentationRequest()
    private let accurateRequest = VNGeneratePersonSegmentationRequest()
    private let sequenceHandler = VNSequenceRequestHandler()
    private var accurateProbed = false
    private var accurateAllowed = false
    private var frameCount = 0
    private var maskEvery = 1
    private var averageMilliseconds = 0.0
    private var maskBuffer: CVPixelBuffer?
    private var maskStats: MaskStats?
    private var maskIsFresh = false
    private var heldMask: CVPixelBuffer?
    private var heldStats: MaskStats?
    private var hadGoodMask = false
    private var misses = 0
    private var chosenMask: CVPixelBuffer?
    private var wordLayer: WordLayer?
    private var wordKey = ""
    private var lastFrame: CVPixelBuffer?
    private var pool: CVPixelBufferPool?
    private var poolWidth = 0
    private var poolHeight = 0

    // Capture queue: the recorder.
    private enum RecordPhase { case idle, starting, recording, finishing, finished }
    private var phase = RecordPhase.idle
    private var writer: AVAssetWriter?
    private var videoWriterInput: AVAssetWriterInput?
    private var audioWriterInput: AVAssetWriterInput?
    private var adaptor: AVAssetWriterInputPixelBufferAdaptor?
    private var recordURL: URL?
    private var recordWidth = 0
    private var recordHeight = 0
    private var recordStart = CMTime.invalid
    private var lastVideoTime = CMTime.invalid
    private var framesWritten = 0
    private var maxSeconds = 5.0
    private var lastProgress = 0.0
    private var finishedResult: RecordingResult?
    /// The last clip handed to the app; its file is removed when the camera stops or records again.
    private var deliveredURL: URL?
    private var pendingStop: ((Result<RecordingResult, CameraFailure>) -> Void)?

    override init() {
        previewView = CameraPreviewView(frame: .zero)
        displayLayer = previewView.displayLayer
        let options: [CIContextOption: Any] = [
            .workingColorSpace: NSNull(),
            .outputColorSpace: NSNull(),
            .cacheIntermediates: false
        ]
        if let device = MTLCreateSystemDefaultDevice() {
            ciContext = CIContext(mtlDevice: device, options: options)
        } else {
            ciContext = CIContext(options: options)
        }
        super.init()
        balancedRequest.qualityLevel = .balanced
        balancedRequest.outputPixelFormat = kCVPixelFormatType_OneComponent8
        accurateRequest.qualityLevel = .accurate
        accurateRequest.outputPixelFormat = kCVPixelFormatType_OneComponent8
        NotificationCenter.default.addObserver(self, selector: #selector(sessionWasInterrupted(_:)), name: .AVCaptureSessionWasInterrupted, object: session)
        NotificationCenter.default.addObserver(self, selector: #selector(sessionRuntimeError(_:)), name: .AVCaptureSessionRuntimeError, object: session)
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    // MARK: - Starting and stopping

    func start(facing: AVCaptureDevice.Position, completion: @escaping (Result<CameraStart, CameraFailure>) -> Void) {
        AVCaptureDevice.requestAccess(for: .video) { granted in
            guard granted else {
                completion(.failure(.denied))
                return
            }
            // A refused microphone still records, without sound.
            AVCaptureDevice.requestAccess(for: .audio) { audioGranted in
                self.sessionQueue.async {
                    do {
                        try self.configure(facing: facing, audio: audioGranted)
                        if !self.session.isRunning { self.session.startRunning() }
                        guard self.session.isRunning else {
                            completion(.failure(.unavailable("The camera could not start.")))
                            return
                        }
                        completion(.success(CameraStart(facing: self.position == .back ? "back" : "front", audio: self.hasAudio)))
                    } catch let failure as CameraFailure {
                        completion(.failure(failure))
                    } catch {
                        completion(.failure(.unavailable(error.localizedDescription)))
                    }
                }
            }
        }
    }

    func stop() {
        captureQueue.async {
            self.cancelRecording(reason: nil)
            self.removeDelivered()
            self.lastFrame = nil
            self.resetMask()
        }
        sessionQueue.async {
            if self.session.isRunning { self.session.stopRunning() }
        }
        displayLayer.flushAndRemoveImage()
    }

    func flip(completion: @escaping (Result<CameraStart, CameraFailure>) -> Void) {
        captureQueue.async {
            guard self.phase == .idle || self.phase == .finished else {
                completion(.failure(.busy))
                return
            }
            self.sessionQueue.async {
                let next: AVCaptureDevice.Position = self.position == .front ? .back : .front
                self.session.beginConfiguration()
                var failure: CameraFailure?
                do {
                    try self.setCamera(next)
                } catch {
                    // Put the camera we had back.
                    try? self.setCamera(self.position)
                    failure = (error as? CameraFailure) ?? .unavailable(error.localizedDescription)
                }
                self.applyConnectionSettings()
                self.session.commitConfiguration()
                self.captureQueue.async { self.resetMask() }
                if let failure = failure {
                    completion(.failure(failure))
                } else {
                    completion(.success(CameraStart(facing: self.position == .back ? "back" : "front", audio: self.hasAudio)))
                }
            }
        }
    }

    func setFilter(_ settings: FilterSettings) {
        lock.lock()
        sharedSettings = settings
        lock.unlock()
    }

    /// The size of the preview on screen, so the word stays inside what the screen shows.
    func setPreviewSize(_ size: CGSize) {
        lock.lock()
        sharedPreviewSize = size
        lock.unlock()
    }

    private func configure(facing: AVCaptureDevice.Position, audio: Bool) throws {
        session.beginConfiguration()
        defer { session.commitConfiguration() }
        session.automaticallyConfiguresCaptureDeviceForWideColor = false
        try setCamera(facing)
        if !outputsAdded {
            videoOutput.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
            videoOutput.alwaysDiscardsLateVideoFrames = true
            videoOutput.setSampleBufferDelegate(self, queue: captureQueue)
            guard session.canAddOutput(videoOutput) else { throw CameraFailure.unavailable("The camera picture is not available.") }
            session.addOutput(videoOutput)
            if audio, let microphone = AVCaptureDevice.default(for: .audio),
               let input = try? AVCaptureDeviceInput(device: microphone), session.canAddInput(input) {
                session.addInput(input)
                if session.canAddOutput(audioOutput) {
                    audioOutput.setSampleBufferDelegate(self, queue: captureQueue)
                    session.addOutput(audioOutput)
                    hasAudio = true
                }
            }
            outputsAdded = true
        }
        applyConnectionSettings()
    }

    /// Call between beginConfiguration and commitConfiguration.
    private func setCamera(_ wanted: AVCaptureDevice.Position) throws {
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: wanted)
                ?? AVCaptureDevice.default(for: .video) else {
            throw CameraFailure.unavailable("This phone has no camera.")
        }
        let input = try AVCaptureDeviceInput(device: device)
        if let current = videoInput {
            session.removeInput(current)
            videoInput = nil
        }
        // Every camera supports .high, so the camera can always be added before the best size is picked.
        session.sessionPreset = .high
        guard session.canAddInput(input) else { throw CameraFailure.unavailable("The camera is not available right now.") }
        session.addInput(input)
        videoInput = input
        position = device.position == .back ? .back : .front
        // 1080 x 1920 portrait when the camera has it.
        if session.canSetSessionPreset(.hd1920x1080) {
            session.sessionPreset = .hd1920x1080
        } else if session.canSetSessionPreset(.hd1280x720) {
            session.sessionPreset = .hd1280x720
        }
        do {
            try device.lockForConfiguration()
            let thirty = device.activeFormat.videoSupportedFrameRateRanges.contains { $0.minFrameRate <= 30 && $0.maxFrameRate >= 30 }
            if thirty {
                device.activeVideoMinFrameDuration = CMTime(value: 1, timescale: 30)
                device.activeVideoMaxFrameDuration = CMTime(value: 1, timescale: 30)
            }
            device.unlockForConfiguration()
        } catch {
            // The camera keeps its own frame rate.
        }
    }

    private func applyConnectionSettings() {
        guard let connection = videoOutput.connection(with: .video) else { return }
        if connection.isVideoOrientationSupported { connection.videoOrientation = .portrait }
        if connection.isVideoMirroringSupported {
            connection.automaticallyAdjustsVideoMirroring = false
            // The front camera is mirrored like a mirror; the word is drawn afterwards, so it always reads the right way round.
            connection.isVideoMirrored = position == .front
        }
        if connection.isVideoStabilizationSupported {
            // Off: .auto picks cinematic stabilization, which delays every frame by ~0.5s, and the preview is drawn from these frames.
            connection.preferredVideoStabilizationMode = .off
        }
    }

    @objc private func sessionWasInterrupted(_ notification: Notification) {
        captureQueue.async {
            if self.phase == .starting || self.phase == .recording {
                self.cancelRecording(reason: CameraFailure(code: "interrupted", message: "Recording was interrupted."))
                self.delegate?.cameraEngine(self, failed: "Recording was interrupted.", code: "interrupted")
            }
        }
    }

    @objc private func sessionRuntimeError(_ notification: Notification) {
        let message = (notification.userInfo?[AVCaptureSessionErrorKey] as? NSError)?.localizedDescription ?? "The camera stopped."
        captureQueue.async {
            if self.phase == .starting || self.phase == .recording {
                self.cancelRecording(reason: .recording(message))
            }
            self.delegate?.cameraEngine(self, failed: message, code: "runtime")
        }
        sessionQueue.async {
            if !self.session.isRunning && self.outputsAdded { self.session.startRunning() }
        }
    }

    // MARK: - Frames

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        if output === audioOutput {
            appendAudio(sampleBuffer)
            return
        }
        guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        let began = CACurrentMediaTime()
        let time = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)
        lastFrame = pixelBuffer
        frameCount += 1

        lock.lock()
        let settings = sharedSettings
        let previewSize = sharedPreviewSize
        lock.unlock()

        var shown = pixelBuffer
        if settings.look != .none {
            if !accurateProbed {
                accurateProbed = true
                probeAccurate(pixelBuffer)
            }
            if let filtered = filteredFrame(pixelBuffer, settings: settings, previewSize: previewSize) {
                shown = filtered
            }
        }
        display(shown, at: time)
        record(shown, at: time)

        guard settings.look != .none else { return }
        let milliseconds = (CACurrentMediaTime() - began) * 1000
        averageMilliseconds = averageMilliseconds == 0 ? milliseconds : averageMilliseconds * 0.9 + milliseconds * 0.1
        // Keep 30 frames a second: drop the accurate cutout first, then cut the person out every other frame.
        if averageMilliseconds > 30 {
            if accurateAllowed && phase == .recording {
                accurateAllowed = false
                averageMilliseconds = 0
            } else {
                maskEvery = 2
            }
        } else if averageMilliseconds < 18 {
            maskEvery = 1
        }
    }

    /// Share of the frame's width the screen shows (the preview fills the screen, so a tall phone crops the sides).
    private func visibleShare(width: Int, height: Int, previewSize: CGSize) -> CGFloat {
        guard previewSize.width > 0, previewSize.height > 0, width > 0, height > 0 else { return 1 }
        let screen = previewSize.width / previewSize.height
        let frame = CGFloat(width) / CGFloat(height)
        return min(1, max(0.2, screen / frame))
    }

    private func filteredFrame(_ pixelBuffer: CVPixelBuffer, settings: FilterSettings, previewSize: CGSize) -> CVPixelBuffer? {
        let width = CVPixelBufferGetWidth(pixelBuffer)
        let height = CVPixelBufferGetHeight(pixelBuffer)
        let share = visibleShare(width: width, height: height, previewSize: previewSize)

        let key = "\(settings.look.rawValue)|\(settings.word)|\(settings.color)|\(width)x\(height)|\(Int(share * 1000))"
        var wordChanged = false
        if key != wordKey {
            wordKey = key
            wordLayer = WordRenderer.make(look: settings.look, word: settings.word, colorHex: settings.color, width: width, height: height, visibleShare: share)
            wordChanged = true
        }

        if maskBuffer == nil || frameCount % maskEvery == 0 {
            updateMask(pixelBuffer)
        }
        if maskIsFresh || wordChanged {
            chosenMask = chooseMask(word: wordLayer, stepHold: maskIsFresh)
            maskIsFresh = false
        }

        guard let output = makeBuffer(width: width, height: height) else { return nil }
        let frame = CIImage(cvPixelBuffer: pixelBuffer)
        let image = FilterCompositor.compose(frame: frame, mask: chosenMask, word: wordLayer)
        ciContext.render(image, to: output, bounds: frame.extent, colorSpace: nil)
        CVBufferPropagateAttachments(pixelBuffer, output)
        return output
    }

    private func updateMask(_ pixelBuffer: CVPixelBuffer) {
        let request = accurateAllowed && phase == .recording ? accurateRequest : balancedRequest
        do {
            try sequenceHandler.perform([request], on: pixelBuffer)
            if let result = request.results?.first {
                maskBuffer = result.pixelBuffer
                maskStats = MaskRules.stats(of: result.pixelBuffer)
            } else {
                maskBuffer = nil
                maskStats = nil
            }
        } catch {
            maskBuffer = nil
            maskStats = nil
        }
        maskIsFresh = true
    }

    /// The mask to cut the person out with, or nil to put the word in front.
    private func chooseMask(word: WordLayer?, stepHold: Bool) -> CVPixelBuffer? {
        if let mask = maskBuffer, let stats = maskStats, MaskRules.usable(stats, word: word) {
            hadGoodMask = true
            misses = 0
            heldMask = mask
            heldStats = stats
            return mask
        }
        if stepHold {
            misses += 1
            if misses > FilterRules.holdFrames { hadGoodMask = false }
        }
        // The last good cutout is reused for a few frames, but only while it still leaves this word readable.
        if hadGoodMask, let held = heldMask, let stats = heldStats, MaskRules.wordReadable(stats, word: word) {
            return held
        }
        return nil
    }

    private func resetMask() {
        maskBuffer = nil
        maskStats = nil
        maskIsFresh = false
        heldMask = nil
        heldStats = nil
        hadGoodMask = false
        misses = 0
        chosenMask = nil
        wordKey = ""
        wordLayer = nil
    }

    /// Times the accurate cutout once, off the camera's thread. It is only used for recording when it fits in a frame.
    private func probeAccurate(_ pixelBuffer: CVPixelBuffer) {
        probeQueue.async {
            let request = VNGeneratePersonSegmentationRequest()
            request.qualityLevel = .accurate
            request.outputPixelFormat = kCVPixelFormatType_OneComponent8
            let handler = VNSequenceRequestHandler()
            var total = 0.0
            for round in 0..<3 {
                let began = CACurrentMediaTime()
                do {
                    try handler.perform([request], on: pixelBuffer)
                } catch {
                    return
                }
                // The first round loads the model and does not count.
                if round > 0 { total += CACurrentMediaTime() - began }
            }
            let milliseconds = total / 2 * 1000
            self.captureQueue.async { self.accurateAllowed = milliseconds <= 20 }
        }
    }

    private func makeBuffer(width: Int, height: Int) -> CVPixelBuffer? {
        if pool == nil || poolWidth != width || poolHeight != height {
            let attributes: [String: Any] = [
                kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
                kCVPixelBufferWidthKey as String: width,
                kCVPixelBufferHeightKey as String: height,
                kCVPixelBufferIOSurfacePropertiesKey as String: [String: Any](),
                kCVPixelBufferMetalCompatibilityKey as String: true
            ]
            var created: CVPixelBufferPool?
            CVPixelBufferPoolCreate(kCFAllocatorDefault, nil, attributes as CFDictionary, &created)
            pool = created
            poolWidth = width
            poolHeight = height
        }
        guard let pool = pool else { return nil }
        var buffer: CVPixelBuffer?
        CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &buffer)
        return buffer
    }

    private func display(_ pixelBuffer: CVPixelBuffer, at time: CMTime) {
        var format: CMVideoFormatDescription?
        CMVideoFormatDescriptionCreateForImageBuffer(allocator: kCFAllocatorDefault, imageBuffer: pixelBuffer, formatDescriptionOut: &format)
        guard let description = format else { return }
        var timing = CMSampleTimingInfo(duration: .invalid, presentationTimeStamp: time, decodeTimeStamp: .invalid)
        var created: CMSampleBuffer?
        CMSampleBufferCreateReadyWithImageBuffer(allocator: kCFAllocatorDefault, imageBuffer: pixelBuffer, formatDescription: description,
                                                 sampleTiming: &timing, sampleBufferOut: &created)
        guard let sample = created else { return }
        // Show it now: the layer has no clock of its own.
        if let attachments = CMSampleBufferGetSampleAttachmentsArray(sample, createIfNecessary: true), CFArrayGetCount(attachments) > 0 {
            let first = unsafeBitCast(CFArrayGetValueAtIndex(attachments, 0), to: CFMutableDictionary.self)
            CFDictionarySetValue(first,
                                 Unmanaged.passUnretained(kCMSampleAttachmentKey_DisplayImmediately).toOpaque(),
                                 Unmanaged.passUnretained(kCFBooleanTrue).toOpaque())
        }
        if displayLayer.status == .failed { displayLayer.flush() }
        displayLayer.enqueue(sample)
    }

    // MARK: - Filter previews

    enum PreviewShape { case round, tall }

    /// One small JPEG per filter from the current frame, as data URLs keyed by the filter's name.
    func filterPreviews(word: String, color: String, insetColor: String, shape: PreviewShape,
                        completion: @escaping (Result<[String: String], CameraFailure>) -> Void) {
        captureQueue.async {
            guard let frame = self.lastFrame else {
                completion(.failure(.unavailable("The camera is not ready yet.")))
                return
            }
            let width = CVPixelBufferGetWidth(frame)
            let height = CVPixelBufferGetHeight(frame)
            guard width > 0, height > 0 else {
                completion(.failure(.unavailable("The camera is not ready yet.")))
                return
            }
            // The cutout for exactly this frame.
            var mask: CVPixelBuffer?
            var stats: MaskStats?
            do {
                try self.sequenceHandler.perform([self.balancedRequest], on: frame)
                if let result = self.balancedRequest.results?.first {
                    mask = result.pixelBuffer
                    stats = MaskRules.stats(of: result.pixelBuffer)
                }
            } catch {
                mask = nil
            }

            let smallWidth = shape == .tall ? 264 : 240
            let scale = CGFloat(smallWidth) / CGFloat(width)
            let smallHeight = max(1, Int((CGFloat(height) * scale).rounded()))
            let source = CIImage(cvPixelBuffer: frame)
                .transformed(by: CGAffineTransform(scaleX: scale, y: CGFloat(smallHeight) / CGFloat(height)))
            // Round: a square near the top, so the word and the face are both in the circle. Tall: a 132:200 card.
            let cropHeight = shape == .tall ? min(smallHeight, smallWidth * 200 / 132) : min(smallHeight, smallWidth)
            let fromTop = min(smallHeight - cropHeight, Int(CGFloat(smallHeight) * (shape == .tall ? 0.02 : 0.04)))
            let crop = CGRect(x: 0, y: smallHeight - fromTop - cropHeight, width: smallWidth, height: cropHeight)
            // A round crop is narrower where the word sits, so the word is fitted a little smaller there.
            let share: CGFloat = shape == .tall ? 1 : 0.76

            var previews: [String: String] = [:]
            for look in CameraLook.allCases {
                var image = source
                if look != .none {
                    let hex = look == .inset ? insetColor : color
                    let layer = WordRenderer.make(look: look, word: word, colorHex: hex, width: smallWidth, height: smallHeight, visibleShare: share)
                    var usable: CVPixelBuffer?
                    if let mask = mask, let stats = stats, MaskRules.usable(stats, word: layer) { usable = mask }
                    image = FilterCompositor.compose(frame: source, mask: usable, word: layer)
                }
                guard let rendered = self.ciContext.createCGImage(image, from: crop),
                      let data = UIImage(cgImage: rendered).jpegData(compressionQuality: 0.82) else { continue }
                previews[look.rawValue] = "data:image/jpeg;base64," + data.base64EncodedString()
            }
            completion(.success(previews))
        }
    }

    // MARK: - Recording

    func startRecording(maxSeconds: Double, bitrate: Int, hevc: Bool, completion: @escaping (Result<Void, CameraFailure>) -> Void) {
        captureQueue.async {
            guard self.phase == .idle || self.phase == .finished else {
                completion(.failure(.busy))
                return
            }
            guard let frame = self.lastFrame else {
                completion(.failure(.unavailable("The camera is not ready yet.")))
                return
            }
            self.discardFinished()
            self.removeDelivered()
            let width = CVPixelBufferGetWidth(frame)
            let height = CVPixelBufferGetHeight(frame)
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("checkin-" + UUID().uuidString + ".mp4")
            do {
                let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
                writer.shouldOptimizeForNetworkUse = true

                var compression: [String: Any] = [
                    AVVideoAverageBitRateKey: bitrate,
                    AVVideoExpectedSourceFrameRateKey: 30,
                    AVVideoMaxKeyFrameIntervalKey: 30
                ]
                if !hevc { compression[AVVideoProfileLevelKey] = AVVideoProfileLevelH264HighAutoLevel }
                let videoSettings: [String: Any] = [
                    AVVideoCodecKey: hevc ? AVVideoCodecType.hevc : AVVideoCodecType.h264,
                    AVVideoWidthKey: width,
                    AVVideoHeightKey: height,
                    AVVideoCompressionPropertiesKey: compression
                ]
                let video = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings)
                video.expectsMediaDataInRealTime = true
                guard writer.canAdd(video) else { throw CameraFailure.recording("This phone cannot record that video format.") }
                writer.add(video)
                let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: video, sourcePixelBufferAttributes: [
                    kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
                    kCVPixelBufferWidthKey as String: width,
                    kCVPixelBufferHeightKey as String: height
                ])

                var audio: AVAssetWriterInput?
                if self.hasAudio {
                    let audioSettings: [String: Any] = [
                        AVFormatIDKey: kAudioFormatMPEG4AAC,
                        AVSampleRateKey: 44_100,
                        AVNumberOfChannelsKey: 1,
                        AVEncoderBitRateKey: 96_000
                    ]
                    let input = AVAssetWriterInput(mediaType: .audio, outputSettings: audioSettings)
                    input.expectsMediaDataInRealTime = true
                    if writer.canAdd(input) {
                        writer.add(input)
                        audio = input
                    }
                }

                self.writer = writer
                self.videoWriterInput = video
                self.audioWriterInput = audio
                self.adaptor = adaptor
                self.recordURL = url
                self.recordWidth = width
                self.recordHeight = height
                self.recordStart = .invalid
                self.lastVideoTime = .invalid
                self.framesWritten = 0
                self.lastProgress = 0
                self.maxSeconds = max(1, maxSeconds)
                self.averageMilliseconds = 0
                self.phase = .starting
                completion(.success(()))
            } catch let failure as CameraFailure {
                completion(.failure(failure))
            } catch {
                completion(.failure(.recording(error.localizedDescription)))
            }
        }
    }

    func stopRecording(completion: @escaping (Result<RecordingResult, CameraFailure>) -> Void) {
        captureQueue.async {
            switch self.phase {
            case .finished:
                if let result = self.finishedResult {
                    self.finishedResult = nil
                    self.phase = .idle
                    self.deliveredURL = result.url
                    completion(.success(result))
                } else {
                    self.phase = .idle
                    completion(.failure(.notRecording))
                }
            case .starting, .recording:
                self.pendingStop = completion
                self.finishRecording()
            case .finishing:
                self.pendingStop = completion
            case .idle:
                completion(.failure(.notRecording))
            }
        }
    }

    private func record(_ pixelBuffer: CVPixelBuffer, at time: CMTime) {
        if phase == .starting {
            guard let writer = writer else { return }
            // The clip keeps the size it started with.
            guard CVPixelBufferGetWidth(pixelBuffer) == recordWidth, CVPixelBufferGetHeight(pixelBuffer) == recordHeight else { return }
            guard writer.startWriting() else {
                failRecording(writer.error?.localizedDescription ?? "The video could not be started.")
                return
            }
            writer.startSession(atSourceTime: time)
            recordStart = time
            phase = .recording
        }
        guard phase == .recording, let input = videoWriterInput, let adaptor = adaptor else { return }
        let elapsed = CMTimeGetSeconds(CMTimeSubtract(time, recordStart))
        if elapsed >= maxSeconds {
            finishRecording()
            return
        }
        if input.isReadyForMoreMediaData {
            if adaptor.append(pixelBuffer, withPresentationTime: time) {
                lastVideoTime = time
                framesWritten += 1
            } else if writer?.status == .failed {
                failRecording(writer?.error?.localizedDescription ?? "The video could not be saved.")
                return
            }
        }
        if elapsed - lastProgress >= 0.1 {
            lastProgress = elapsed
            delegate?.cameraEngine(self, recordingProgress: elapsed, finished: false)
        }
    }

    private func appendAudio(_ sampleBuffer: CMSampleBuffer) {
        guard phase == .recording, let input = audioWriterInput, input.isReadyForMoreMediaData else { return }
        let time = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)
        guard recordStart.isValid, CMTimeCompare(time, recordStart) >= 0 else { return }
        input.append(sampleBuffer)
    }

    private func finishRecording() {
        guard phase == .recording, framesWritten > 0, let writer = writer, let url = recordURL else {
            if phase == .starting || phase == .recording {
                failRecording("Nothing was recorded.")
            }
            return
        }
        phase = .finishing
        let seconds = max(0, CMTimeGetSeconds(CMTimeSubtract(lastVideoTime, recordStart))) + 1.0 / 30.0
        let width = recordWidth
        let height = recordHeight
        videoWriterInput?.markAsFinished()
        audioWriterInput?.markAsFinished()
        writer.finishWriting {
            self.captureQueue.async {
                let completed = writer.status == .completed
                let message = writer.error?.localizedDescription ?? "The video could not be saved."
                self.releaseWriter()
                guard completed else {
                    try? FileManager.default.removeItem(at: url)
                    self.phase = .idle
                    let failure = CameraFailure.recording(message)
                    if let pending = self.pendingStop {
                        self.pendingStop = nil
                        pending(.failure(failure))
                    } else {
                        self.delegate?.cameraEngine(self, failed: failure.message, code: failure.code)
                    }
                    return
                }
                let result = RecordingResult(url: url, duration: seconds, width: width, height: height, mimeType: "video/mp4")
                self.delegate?.cameraEngine(self, recordingProgress: seconds, finished: true)
                if let pending = self.pendingStop {
                    self.pendingStop = nil
                    self.phase = .idle
                    self.deliveredURL = result.url
                    pending(.success(result))
                } else {
                    self.finishedResult = result
                    self.phase = .finished
                }
            }
        }
    }

    private func failRecording(_ message: String) {
        let failure = CameraFailure.recording(message)
        let pending = pendingStop
        pendingStop = nil
        cancelRecording(reason: nil)
        if let pending = pending {
            pending(.failure(failure))
        } else {
            delegate?.cameraEngine(self, failed: failure.message, code: failure.code)
        }
    }

    /// Drops whatever is being recorded. A waiting `stopRecording` gets `reason`. A file that is already being finished is left to finish.
    private func cancelRecording(reason: CameraFailure?) {
        if phase == .starting || phase == .recording {
            if let writer = writer, writer.status == .writing {
                writer.cancelWriting()
            }
            if let url = recordURL {
                try? FileManager.default.removeItem(at: url)
            }
            releaseWriter()
            phase = .idle
        }
        discardFinished()
        if phase == .idle, let pending = pendingStop {
            pendingStop = nil
            pending(.failure(reason ?? .notRecording))
        }
    }

    private func discardFinished() {
        if let result = finishedResult {
            try? FileManager.default.removeItem(at: result.url)
            finishedResult = nil
        }
        if phase == .finished { phase = .idle }
    }

    private func removeDelivered() {
        if let url = deliveredURL {
            try? FileManager.default.removeItem(at: url)
            deliveredURL = nil
        }
    }

    private func releaseWriter() {
        writer = nil
        videoWriterInput = nil
        audioWriterInput = nil
        adaptor = nil
        recordURL = nil
    }
}
