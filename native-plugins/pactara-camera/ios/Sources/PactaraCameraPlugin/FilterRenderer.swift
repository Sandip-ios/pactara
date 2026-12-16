import CoreGraphics
import CoreImage
import CoreText
import CoreVideo
import Foundation

/// The same filter keys as the web app (DAY_LOOKS in src/lib/day-filter.ts).
enum CameraLook: String, CaseIterable {
    case none, solid, outline, inset, stack
}

struct FilterSettings: Equatable {
    var look: CameraLook = .none
    var word: String = ""
    /// "#RRGGBB"
    var color: String = ""
}

/// The numbers below mirror src/lib/day-filter.ts and src/lib/person-segmenter.ts so the native
/// filters look and behave like the web ones.
enum FilterRules {
    /// The word is fitted to this share of the frame width...
    static let wordWidth: CGFloat = 0.77
    /// ...or to this share of what the screen shows, when the screen crops the sides.
    static let wordVisible: CGFloat = 0.92
    /// Vertical center of the word, from the top.
    static let wordCenter: CGFloat = 0.22
    static let stretch: CGFloat = 1.8
    static let stackRows = 7
    static let stackRowHeight: CGFloat = 0.78
    static let stackOutlineAlpha: CGFloat = 0.75
    static let stackSolidRow = 2
    static let wordAlpha: CGFloat = 0.92
    /// Background brightness behind the person.
    static let backgroundLevel: CGFloat = 0.55
    /// Brightness of the whole clip when the word has to sit in front (30% darker).
    static let frontLevel: CGFloat = 0.70
    /// Sideways blur reach, as a share of the frame width.
    static let blurReach: CGFloat = 0.05
    static let cream = "#E2D6BA"
    static let fallbackColor = "#E8B888"

    /// The word and the person are compared on a grid this fine.
    static let grid = 96
    /// Less than this share of the frame marked as a person: nobody was found.
    static let nobody = 0.004
    /// More than this share of the frame: a close-up (or a broken mask), not a cutout.
    static let frameLimit = 0.85
    /// More than this share of the word's own pixels hidden: the word goes in front.
    static let wordLimit = 0.35
    /// Unusable masks in a row that still reuse the last good one.
    static let holdFrames = 6
}

enum PactaraCameraResources {
    static var bundle: Bundle {
        #if SWIFT_PACKAGE
        return Bundle.module
        #else
        return Bundle(for: PactaraCameraPlugin.self)
        #endif
    }
}

/// One drawn word: the picture, and where its pixels are on the comparison grid.
final class WordLayer {
    let image: CIImage
    let ink: [UInt8]
    let rows: Int

    init(image: CIImage, ink: [UInt8], rows: Int) {
        self.image = image
        self.ink = ink
        self.rows = rows
    }
}

enum WordRenderer {
    private static let probeSize: CGFloat = 200

    /// Bebas Neue from the plugin's bundle; a condensed system face if the file is ever missing.
    private static let font: CTFont = {
        for bundle in [PactaraCameraResources.bundle, Bundle.main] {
            guard let url = bundle.url(forResource: "BebasNeue-Regular", withExtension: "ttf"),
                  let provider = CGDataProvider(url: url as CFURL),
                  let graphicsFont = CGFont(provider) else { continue }
            return CTFontCreateWithGraphicsFont(graphicsFont, probeSize, nil, nil)
        }
        return CTFontCreateWithName("HelveticaNeue-CondensedBold" as CFString, probeSize, nil)
    }()

    static func color(_ hex: String) -> CGColor {
        var text = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if text.hasPrefix("#") { text.removeFirst() }
        var value: UInt64 = 0
        if text.count != 6 || !Scanner(string: text).scanHexInt64(&value) {
            // #E8B888, the web fallback color.
            value = 0xE8B888
        }
        let red = CGFloat((value >> 16) & 0xFF) / 255
        let green = CGFloat((value >> 8) & 0xFF) / 255
        let blue = CGFloat(value & 0xFF) / 255
        return CGColor(srgbRed: red, green: green, blue: blue, alpha: 1)
    }

    /// The word as an outline at the probe size: baseline at y = 0, starting at x = 0.
    private static func textPath(_ text: String) -> (path: CGPath, advance: CGFloat)? {
        let attributes: [NSAttributedString.Key: Any] = [NSAttributedString.Key(kCTFontAttributeName as String): font]
        let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: attributes))
        let advance = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
        let path = CGMutablePath()
        let runs = CTLineGetGlyphRuns(line) as! [CTRun]
        for run in runs {
            let count = CTRunGetGlyphCount(run)
            if count <= 0 { continue }
            var glyphs = [CGGlyph](repeating: 0, count: count)
            var positions = [CGPoint](repeating: .zero, count: count)
            CTRunGetGlyphs(run, CFRange(location: 0, length: 0), &glyphs)
            CTRunGetPositions(run, CFRange(location: 0, length: 0), &positions)
            // A run can use another face when Bebas Neue lacks a character.
            var runFont = font
            let runAttributes = CTRunGetAttributes(run) as NSDictionary
            if let value = runAttributes[kCTFontAttributeName as String] {
                runFont = value as! CTFont
            }
            for index in 0..<count {
                guard let glyph = CTFontCreatePathForGlyph(runFont, glyphs[index], nil) else { continue }
                let move = CGAffineTransform(translationX: positions[index].x, y: positions[index].y)
                path.addPath(glyph, transform: move)
            }
        }
        if path.isEmpty || advance <= 0 { return nil }
        return (path, advance)
    }

    /**
     The word for one filter on a see-through layer the size of the frame, or nil when there is nothing to draw.
     `visibleShare` is how much of the frame's width the screen shows (1 when nothing is cropped).
     */
    static func make(look: CameraLook, word: String, colorHex: String, width: Int, height: Int, visibleShare: CGFloat) -> WordLayer? {
        let text = word.trimmingCharacters(in: .whitespacesAndNewlines)
        guard look != .none, !text.isEmpty, width > 0, height > 0, let measured = textPath(text) else { return nil }
        let frameWidth = CGFloat(width)
        let frameHeight = CGFloat(height)
        let target = max(1, min(frameWidth * FilterRules.wordWidth, frameWidth * visibleShare * FilterRules.wordVisible))
        let scale = target / measured.advance
        let size = probeSize * scale
        let box = measured.path.boundingBoxOfPath
        if box.isNull || box.isEmpty { return nil }
        let ascent = min(size * 1.1, max(size * 0.5, box.maxY * scale))
        let descent = min(size * 0.35, max(0, -box.minY) * scale)
        let textHeight = ascent + descent
        if textHeight <= 0 { return nil }

        let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()
        guard let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                                      space: colorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        let color = WordRenderer.color(colorHex)
        let soft = max(0.5, 0.8 * frameWidth / 390)

        // The word's outline placed with its box centered `centerFromTop` px down the frame.
        func placed(centerFromTop: CGFloat, stretch: CGFloat) -> CGPath {
            let boxHeight = textHeight * stretch
            let top = frameHeight - centerFromTop + boxHeight / 2
            let baseline = top - ascent * stretch
            var transform = CGAffineTransform(translationX: (frameWidth - target) / 2, y: baseline).scaledBy(x: scale, y: scale * stretch)
            return measured.path.copy(using: &transform) ?? measured.path
        }
        func fill(_ path: CGPath, alpha: CGFloat) {
            context.saveGState()
            context.setAlpha(alpha)
            context.setShadow(offset: .zero, blur: soft, color: color)
            context.setFillColor(color)
            context.addPath(path)
            context.fillPath()
            context.restoreGState()
        }
        // An even outline outside the letters: a thick stroke with the letters cut back out.
        func outline(_ path: CGPath, radius: CGFloat, alpha: CGFloat) {
            context.saveGState()
            context.setAlpha(alpha)
            context.setShadow(offset: .zero, blur: soft, color: color)
            context.setStrokeColor(color)
            context.setLineWidth(radius * 2)
            context.setLineJoin(.round)
            context.addPath(path)
            context.strokePath()
            context.restoreGState()
            context.saveGState()
            context.setBlendMode(.destinationOut)
            context.setFillColor(CGColor(gray: 0, alpha: 1))
            context.addPath(path)
            context.fillPath()
            context.restoreGState()
        }

        var rows = 1
        switch look {
        case .stack:
            rows = FilterRules.stackRows
            let rowHeight = frameHeight / CGFloat(rows)
            let stretch = rowHeight * FilterRules.stackRowHeight / textHeight
            let stroke = max(1, frameWidth * 0.004)
            for row in 0..<rows {
                let path = placed(centerFromTop: rowHeight * (CGFloat(row) + 0.5), stretch: stretch)
                if row == FilterRules.stackSolidRow {
                    fill(path, alpha: FilterRules.wordAlpha)
                } else {
                    outline(path, radius: stroke, alpha: FilterRules.wordAlpha * FilterRules.stackOutlineAlpha)
                }
            }
        case .outline:
            outline(placed(centerFromTop: frameHeight * FilterRules.wordCenter, stretch: FilterRules.stretch),
                    radius: max(1.5, frameWidth * 0.01), alpha: FilterRules.wordAlpha)
        default:
            // Solid and Inset: the word filled.
            fill(placed(centerFromTop: frameHeight * FilterRules.wordCenter, stretch: FilterRules.stretch), alpha: FilterRules.wordAlpha)
        }

        guard let image = context.makeImage() else { return nil }

        // Where the word's pixels are, on the comparison grid (row 0 is the top of the frame).
        let grid = FilterRules.grid
        var ink = [UInt8](repeating: 0, count: grid * grid)
        if let data = context.data {
            let rowBytes = context.bytesPerRow
            let bytes = data.bindMemory(to: UInt8.self, capacity: rowBytes * height)
            for gridY in 0..<grid {
                let y0 = gridY * height / grid
                let y1 = max(y0 + 1, (gridY + 1) * height / grid)
                for gridX in 0..<grid {
                    let x0 = gridX * width / grid
                    let x1 = max(x0 + 1, (gridX + 1) * width / grid)
                    var sum = 0
                    var samples = 0
                    var y = y0
                    while y < y1 && y < height {
                        var x = x0
                        while x < x1 && x < width {
                            sum += Int(bytes[y * rowBytes + x * 4 + 3])
                            samples += 1
                            x += 2
                        }
                        y += 2
                    }
                    ink[gridY * grid + gridX] = UInt8(samples > 0 ? min(255, sum / samples) : 0)
                }
            }
        }
        return WordLayer(image: CIImage(cgImage: image), ink: ink, rows: rows)
    }
}

/// What a person mask covers, read on the comparison grid.
struct MaskStats {
    /// Share of the frame marked as the person.
    let coverage: Double
    /// 0...255 per grid cell, row 0 at the top.
    let grid: [UInt8]
}

enum MaskRules {
    static func stats(of mask: CVPixelBuffer) -> MaskStats? {
        guard CVPixelBufferGetPixelFormatType(mask) == kCVPixelFormatType_OneComponent8 else { return nil }
        CVPixelBufferLockBaseAddress(mask, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(mask) else { return nil }
        let width = CVPixelBufferGetWidth(mask)
        let height = CVPixelBufferGetHeight(mask)
        let rowBytes = CVPixelBufferGetBytesPerRow(mask)
        if width <= 0 || height <= 0 { return nil }
        let bytes = base.assumingMemoryBound(to: UInt8.self)
        let grid = FilterRules.grid
        var cells = [UInt8](repeating: 0, count: grid * grid)
        var marked = 0
        for gridY in 0..<grid {
            let y = min(height - 1, (gridY * height + height / 2) / grid)
            for gridX in 0..<grid {
                let x = min(width - 1, (gridX * width + width / 2) / grid)
                let value = bytes[y * rowBytes + x]
                cells[gridY * grid + gridX] = value
                if value > 127 { marked += 1 }
            }
        }
        return MaskStats(coverage: Double(marked) / Double(grid * grid), grid: cells)
    }

    /// Share of the word's own pixels the person would cover; a stacked word is judged by its clearest row. Nil when it cannot be measured.
    static func hidden(word: WordLayer, person: [UInt8]) -> Double? {
        let grid = FilterRules.grid
        let rows = max(1, word.rows)
        var best: Double?
        for row in 0..<rows {
            let y0 = row * grid / rows
            let y1 = (row + 1) * grid / rows
            var ink = 0.0
            var covered = 0.0
            var index = y0 * grid
            let end = min(y1 * grid, word.ink.count, person.count)
            while index < end {
                let weight = Double(word.ink[index])
                if weight > 0 {
                    ink += weight
                    covered += weight * Double(person[index]) / 255
                }
                index += 1
            }
            if ink <= 0 { continue }
            let share = covered / ink
            if best == nil || share < (best ?? share) { best = share }
        }
        return best
    }

    /// Whether the mask still leaves this word readable (always true without a word).
    static func wordReadable(_ stats: MaskStats, word: WordLayer?) -> Bool {
        guard let word = word else { return true }
        guard let share = hidden(word: word, person: stats.grid) else { return false }
        return share <= FilterRules.wordLimit
    }

    /// A real cutout that leaves the word readable: the person is drawn over the word. Otherwise the word goes in front.
    static func usable(_ stats: MaskStats, word: WordLayer?) -> Bool {
        if stats.coverage < FilterRules.nobody || stats.coverage > FilterRules.frameLimit { return false }
        return wordReadable(stats, word: word)
    }
}

enum FilterCompositor {
    private static func darkened(_ image: CIImage, to level: CGFloat) -> CIImage {
        return image.applyingFilter("CIColorMatrix", parameters: [
            "inputRVector": CIVector(x: level, y: 0, z: 0, w: 0),
            "inputGVector": CIVector(x: 0, y: level, z: 0, w: 0),
            "inputBVector": CIVector(x: 0, y: 0, z: level, w: 0),
            "inputAVector": CIVector(x: 0, y: 0, z: 0, w: 1)
        ])
    }

    /// The person mask stretched over the frame, with a slightly feathered edge.
    private static func maskImage(_ mask: CVPixelBuffer, extent: CGRect) -> CIImage {
        let raw = CIImage(cvPixelBuffer: mask)
        let feathered = raw.clampedToExtent().applyingGaussianBlur(sigma: 1.2).cropped(to: raw.extent)
        let scaleX = extent.width / max(1, raw.extent.width)
        let scaleY = extent.height / max(1, raw.extent.height)
        return feathered.transformed(by: CGAffineTransform(scaleX: scaleX, y: scaleY)).cropped(to: extent)
    }

    /**
     One finished frame. With a usable `mask` the background is blurred sideways and darkened, the word
     sits on it and the sharp person goes on top. Without one the whole frame is darkened a little and
     the word sits in front, so the filter always reads.
     */
    static func compose(frame: CIImage, mask: CVPixelBuffer?, word: WordLayer?) -> CIImage {
        let extent = frame.extent
        guard let mask = mask else {
            let dimmed = darkened(frame, to: FilterRules.frontLevel)
            guard let word = word else { return dimmed }
            return word.image.composited(over: dimmed).cropped(to: extent)
        }
        // Blurred at a quarter of the size: cheaper, and it only ever shows behind the person.
        let shrink: CGFloat = 0.25
        let small = frame.transformed(by: CGAffineTransform(scaleX: shrink, y: shrink))
        let blurred = small.clampedToExtent()
            .applyingFilter("CIMotionBlur", parameters: [kCIInputRadiusKey: extent.width * FilterRules.blurReach * shrink, kCIInputAngleKey: 0])
            .cropped(to: small.extent)
            .transformed(by: CGAffineTransform(scaleX: 1 / shrink, y: 1 / shrink))
            .cropped(to: extent)
        var background = darkened(blurred, to: FilterRules.backgroundLevel)
        if let word = word {
            background = word.image.composited(over: background).cropped(to: extent)
        }
        return frame.applyingFilter("CIBlendWithRedMask", parameters: [
            kCIInputBackgroundImageKey: background,
            kCIInputMaskImageKey: maskImage(mask, extent: extent)
        ]).cropped(to: extent)
    }
}
