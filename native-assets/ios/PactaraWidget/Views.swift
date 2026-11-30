import AppIntents
import SwiftUI
import WidgetKit

// Draws the server's views to the approved boards in design/widgets.html.
// Sizes: small 158x158 (padding 13), medium 338x158 (padding 13/14), radius
// from the system (22 on current iPhones). SF Pro at the boards' sizes/weights.

extension Color {
    init(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        self.init(.sRGB, red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255, opacity: 1)
    }
    static let pInk = Color(hex: "#1C1917")
    static let pMuted = Color(hex: "#78716C")
    static let pPurple = Color(hex: "#7C3AED")
    static let pTrack = Color(hex: "#F0EDE9")
    static let pStrip = Color(hex: "#F7F4EF")
    static let pSkel = Color(hex: "#EFEAE4")
}

// MARK: Token substitution

struct Fill {
    let entry: PactaraEntry
    func callAsFunction(_ s: String) -> String {
        var out = s
        if out.contains("{left}") || out.contains("{LEFT}") {
            let ms = max(0, (entry.midnight ?? entry.date).timeIntervalSince(entry.date)) * 1000
            let min = Int(ceil(ms / 60000))
            out = out.replacingOccurrences(of: "{left}", with: min >= 60 ? "\(min / 60)h" : "\(min)m")
            out = out.replacingOccurrences(of: "{LEFT}", with: min >= 60 ? "\(min / 60)H \(min % 60)M" : "\(min)M")
        }
        let snap = entry.running
        out = out.replacingOccurrences(of: "{title}", with: (snap?.title.isEmpty == false ? snap!.title : "Your workout"))
        out = out.replacingOccurrences(of: "{exercise_long}", with: snap?.longLine ?? "")
        out = out.replacingOccurrences(of: "{exercise}", with: snap?.shortLine ?? "")
        return out
    }
}

/// A number, or the live workout timer for "{timer}".
struct BigText: View {
    let text: String
    let entry: PactaraEntry
    let size: CGFloat
    let color: Color
    var body: some View {
        Group {
            if text == "{timer}", let start = entry.runningStart {
                Text(timerInterval: start...Date.distantFuture, countsDown: false)
                    .monospacedDigit()
            } else {
                Text(Fill(entry: entry)(text == "{timer}" ? "0:00" : text))
            }
        }
        .font(.system(size: size, weight: .heavy))
        .tracking(-1.3)
        .foregroundStyle(color)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }
}

struct Mut: View {
    let text: String
    var body: some View {
        if !text.isEmpty {
            Text(text).font(.system(size: 11, weight: .semibold)).foregroundStyle(Color.pMuted).lineLimit(1).padding(.top, 1)
        }
    }
}

// MARK: Avatars

struct Face: View {
    let face: WidgetFace
    let size: CGFloat
    let avatars: [String: Data]
    var body: some View {
        ZStack(alignment: .bottomTrailing) {
            Group {
                if let u = face.avatarUrl, let data = avatars[u], let img = UIImage(data: data) {
                    Image(uiImage: img).resizable().scaledToFill()
                } else {
                    Color(hex: face.color).overlay(Text(String(face.name.prefix(1))).font(.system(size: size * 0.42, weight: .bold)).foregroundStyle(.white))
                }
            }
            .frame(width: size, height: size)
            .clipShape(Circle())
            .overlay(Circle().stroke(Color.white, lineWidth: 2))
            .grayscale(face.in ? 0 : 1)
            .opacity(face.in ? 1 : 0.55)
            if face.in {
                Circle().fill(Color(hex: "#16A34A")).frame(width: 11, height: 11)
                    .overlay(Circle().stroke(Color.white, lineWidth: 1.5)).offset(x: 3, y: 3)
            }
        }
    }
}

struct Faces: View {
    let faces: [WidgetFace]
    let size: CGFloat
    let avatars: [String: Data]
    var body: some View {
        HStack(spacing: -8) {
            ForEach(Array(faces.enumerated()), id: \.offset) { _, f in Face(face: f, size: size, avatars: avatars) }
        }
    }
}

// MARK: Buttons

struct IconView: View {
    let name: String
    var body: some View {
        switch name {
        case "cam": Image(systemName: "camera").font(.system(size: 12, weight: .bold))
        case "play": Image(systemName: "play.fill").font(.system(size: 9, weight: .bold))
        case "check": Image(systemName: "checkmark").font(.system(size: 12, weight: .heavy))
        case "bell": Image(systemName: "bell").font(.system(size: 11, weight: .bold))
        default: EmptyView()
        }
    }
}

struct Pill: View {
    let button: WidgetButton
    var full = false
    var colors: (Color, Color) {
        switch button.kind {
        case "soft": return (Color(hex: "#F1ECFF"), Color(hex: "#6D28D9"))
        case "o": return (Color(hex: "#F97316"), .white)
        case "g": return (Color(hex: "#DCFCE7"), Color(hex: "#15803D"))
        case "w": return (.white, .pInk)
        default: return (.pPurple, .white)
        }
    }
    var body: some View {
        HStack(spacing: 5) {
            IconView(name: button.icon)
            Text(button.label).font(.system(size: 12.5, weight: .bold)).lineLimit(1)
        }
        .padding(.horizontal, 12)
        .frame(height: 30)
        .frame(maxWidth: full ? .infinity : nil)
        .background(Capsule().fill(colors.0))
        .foregroundStyle(colors.1)
    }
}

/// Medium/lock: open-links are Links; Ate it and Nudge run App Intents in place.
struct ActionButton: View {
    let button: WidgetButton
    var full = false
    var linksAllowed = true
    var body: some View {
        switch button.action {
        case .ateIt(let slug, let slot, let eatenOn):
            Button(intent: AteItIntent(slug: slug, slot: slot, eatenOn: eatenOn)) { Pill(button: button, full: full) }.buttonStyle(.plain)
        case .nudge(let groupId, let userIds):
            Button(intent: NudgeIntent(groupId: groupId, userIds: userIds)) { Pill(button: button, full: full) }.buttonStyle(.plain)
        case .open(let url):
            if linksAllowed, let u = URL(string: url) { Link(destination: u) { Pill(button: button, full: full) } }
            else { Pill(button: button, full: full) }
        }
    }
}

extension WidgetButton {
    var openURL: URL? { if case .open(let u) = action { return URL(string: u) }; return nil }
}

// MARK: Small

struct SmallWidgetView: View {
    let entry: PactaraEntry
    let card: SmallCard
    var body: some View {
        let fill = Fill(entry: entry)
        let fg = Color(hex: card.fg)
        ZStack(alignment: .topLeading) {
            VStack(alignment: .leading, spacing: 0) {
                Text(card.tag).font(.system(size: 10, weight: .heavy)).tracking(0.5).foregroundStyle(Color(hex: card.tagColor)).lineLimit(1)
                HStack(spacing: 4) {
                    BigText(text: card.big, entry: entry, size: card.big.count > 3 || card.big == "{timer}" ? 30 : 34, color: Color(hex: card.bigColor))
                    if !card.emoji.isEmpty { Text(card.emoji).font(.system(size: 19)) }
                }.padding(.top, 5)
                Text(fill(card.sub)).font(.system(size: 12, weight: .bold)).foregroundStyle(fg).lineSpacing(1).lineLimit(2).padding(.top, 5)
                if let mid = card.mid { Mut(text: fill(mid)) }
                Spacer(minLength: 0)
                bottom
            }
        }
        .padding(13)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    @ViewBuilder var bottom: some View {
        if entry.offline {
            HStack(spacing: 5) {
                Image(systemName: "wifi.slash").font(.system(size: 11, weight: .bold)).foregroundStyle(Color.pMuted)
                Text("Updated \(entry.updatedAt.map { $0.formatted(date: .omitted, time: .shortened) } ?? "earlier")")
                    .font(.system(size: 11, weight: .bold)).foregroundStyle(Color.pMuted)
            }
        } else {
            switch card.bottom.type {
            case "button":
                if let b = card.bottom.button { ActionButton(button: b, full: true, linksAllowed: false) }
            case "crew":
                VStack(alignment: .leading, spacing: 0) {
                    if let faces = card.bottom.faces, !faces.isEmpty { Faces(faces: faces, size: 24, avatars: entry.avatars) }
                    Text(card.bottom.text ?? "").font(.system(size: card.bottom.textSize ?? 11, weight: .bold))
                        .foregroundStyle(Color(hex: card.bottom.textColor ?? "#57534E")).lineLimit(1).padding(.top, card.bottom.textGap ?? 5)
                }
            case "tomorrow":
                VStack(alignment: .leading, spacing: 0) {
                    Text("TOMORROW").font(.system(size: 10.5, weight: .bold)).tracking(0.3).foregroundStyle(Color.pMuted)
                    Text(card.bottom.title ?? "").font(.system(size: 12.5, weight: .bold)).foregroundStyle(Color.pInk).lineLimit(1)
                }
            default: EmptyView()
            }
        }
    }

    /// Small widgets open one URL: the bottom button's, else the view's.
    static func url(_ view: WidgetView) -> URL? {
        view.small.bottom.button?.openURL ?? URL(string: view.url)
    }
}

// MARK: Medium

struct MediumWidgetView: View {
    let entry: PactaraEntry
    let card: MediumCard
    var body: some View {
        let fill = Fill(entry: entry)
        let dark = card.bg.uppercased() == "#1C1917"
        let ink: Color = dark ? .white : .pInk
        ZStack(alignment: .bottom) {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    HStack(spacing: 3) {
                        Text(fill(card.head.left)).font(.system(size: card.head.chevron ? 12 : 10, weight: .heavy)).tracking(card.head.chevron ? 0 : 0.5).foregroundStyle(Color(hex: card.head.color)).lineLimit(1)
                        if card.head.chevron { Image(systemName: "chevron.down").font(.system(size: 10, weight: .heavy)).foregroundStyle(Color(hex: card.head.color)) }
                    }
                    Spacer()
                    headRight(ink)
                }
                ForEach(Array(card.blocks.enumerated()), id: \.offset) { _, block in blockView(block, fill: fill, ink: ink) }
                Spacer(minLength: 0)
            }
            footer(fill: fill, ink: ink)
        }
        .padding(.vertical, 13)
        .padding(.horizontal, 14)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    @ViewBuilder func headRight(_ ink: Color) -> some View {
        if entry.offline {
            HStack(spacing: 4) {
                Image(systemName: "wifi.slash").font(.system(size: 10, weight: .bold))
                Text("Updated \(entry.updatedAt.map { $0.formatted(date: .omitted, time: .shortened) } ?? "earlier")").font(.system(size: 11, weight: .bold))
            }.foregroundStyle(Color.pMuted)
        } else {
            switch card.head.right.type {
            case "text":
                if card.head.right.text == "{timer}" {
                    BigText(text: "{timer}", entry: entry, size: 12, color: ink)
                } else {
                    Text(card.head.right.text ?? "").font(.system(size: 12, weight: .heavy)).foregroundStyle(ink)
                }
            case "faces":
                HStack(spacing: 5) {
                    Faces(faces: card.head.right.faces ?? [], size: 18, avatars: entry.avatars)
                    Text(card.head.right.text ?? "").font(.system(size: 12, weight: .heavy)).foregroundStyle(ink)
                }
            default: EmptyView()
            }
        }
    }

    @ViewBuilder func blockView(_ b: MediumBlock, fill: Fill, ink: Color) -> some View {
        switch b.type {
        case "workout":
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(fill(b.title ?? "")).font(.system(size: 15.5, weight: .heavy)).tracking(-0.3).foregroundStyle(ink).lineLimit(1)
                    Mut(text: fill(b.meta ?? ""))
                }
                Spacer(minLength: 8)
                if let button = b.button { ActionButton(button: button) }
            }.padding(.top, 7)
        case "meal":
            HStack(alignment: .center, spacing: 10) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(b.title ?? "").font(.system(size: 13, weight: .bold)).foregroundStyle(ink).lineLimit(1)
                    GeometryReader { g in
                        ZStack(alignment: .leading) {
                            Capsule().fill(Color.pTrack)
                            Capsule().fill(Color(hex: "#F97316")).frame(width: g.size.width * CGFloat((b.pct ?? 0) / 100))
                        }
                    }.frame(height: 5).padding(.top, 6)
                    Mut(text: b.meta ?? "")
                }
                if let button = b.button { ActionButton(button: button) }
            }.padding(.top, b.top ?? 7)
        case "sep":
            Rectangle().fill(Color.pTrack).frame(height: 1).padding(.vertical, 9)
        case "headline", "welcome":
            VStack(alignment: .leading, spacing: 0) {
                Text(fill(b.text ?? "")).font(.system(size: b.type == "welcome" ? 17 : 16, weight: .heavy)).foregroundStyle(ink).lineSpacing(1).lineLimit(2)
                Mut(text: fill(b.sub ?? ""))
            }.padding(.top, 8)
        case "crew":
            HStack(spacing: 10) {
                Faces(faces: b.faces ?? [], size: 34, avatars: entry.avatars)
                VStack(alignment: .leading, spacing: 0) {
                    Text(b.count ?? "").font(.system(size: 15, weight: .heavy)).foregroundStyle(ink)
                    Mut(text: b.sub ?? "")
                }
            }.padding(.top, 9)
        case "rest":
            HStack(spacing: 8) {
                Image(systemName: "moon.fill").font(.system(size: 16)).foregroundStyle(Color(hex: "#7C5CD6"))
                VStack(alignment: .leading, spacing: 0) {
                    Text(b.title ?? "").font(.system(size: 15.5, weight: .heavy)).foregroundStyle(ink).lineLimit(1)
                    Mut(text: b.sub ?? "")
                }
            }.padding(.top, 7)
        default: EmptyView()
        }
    }

    @ViewBuilder func footer(fill: Fill, ink: Color) -> some View {
        switch card.footer.type {
        case "strip":
            HStack {
                HStack(spacing: 7) {
                    Faces(faces: card.footer.faces ?? [], size: 22, avatars: entry.avatars)
                    Text(card.footer.text ?? "").font(.system(size: 11.5, weight: .bold)).foregroundStyle(Color.pInk).lineLimit(1)
                }
                Spacer(minLength: 6)
                if let link = card.footer.link, let u = URL(string: link.url) {
                    Link(destination: u) { Text(link.label).font(.system(size: 12, weight: .bold)).foregroundStyle(Color.pPurple) }
                }
            }
            .padding(.leading, 9).padding(.trailing, 8).padding(.vertical, 6)
            .background(RoundedRectangle(cornerRadius: 12).fill(Color.pStrip))
        case "bar":
            HStack {
                if let left = card.footer.left {
                    switch left.type {
                    case "faces": Faces(faces: left.faces ?? [], size: 26, avatars: entry.avatars)
                    case "link":
                        if let u = URL(string: left.url ?? "") { Link(destination: u) { Text(left.label ?? "").font(.system(size: 11.5, weight: .bold)).foregroundStyle(Color.pPurple) } }
                    case "button": if let b = left.button { ActionButton(button: b) }
                    default: Text(left.text ?? "").font(.system(size: 11.5, weight: .semibold)).foregroundStyle(Color.pMuted).lineLimit(1)
                    }
                }
                Spacer(minLength: 6)
                if let b = card.footer.button { ActionButton(button: b) }
            }
        default: EmptyView()
        }
    }
}

// MARK: Lock screen

struct CircularWidgetView: View {
    let entry: PactaraEntry
    let card: CircularCard
    var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            if let p = card.progress {
                Circle().stroke(Color.white.opacity(0.3), lineWidth: 5).padding(5.5)
                Circle().trim(from: 0, to: max(0.001, min(1, p))).stroke(Color.white, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                    .rotationEffect(.degrees(-90)).padding(5.5)
            }
            VStack(spacing: 1) {
                if card.label == "{timer}", let start = entry.runningStart {
                    Text(timerInterval: start...Date.distantFuture, countsDown: false).font(.system(size: 12, weight: .heavy)).monospacedDigit().multilineTextAlignment(.center)
                } else {
                    Text(Fill(entry: entry)(card.label)).font(.system(size: 15, weight: .heavy)).minimumScaleFactor(0.6)
                }
                Text(card.sub).font(.system(size: 8.5, weight: .bold)).opacity(0.85)
            }
        }
        .foregroundStyle(.white)
    }
}

struct RectangularWidgetView: View {
    let entry: PactaraEntry
    let card: RectangularCard
    var body: some View {
        let fill = Fill(entry: entry)
        VStack(alignment: .leading, spacing: 0) {
            Text(fill(card.line1)).font(.system(size: 10.5, weight: .heavy)).opacity(0.9).lineLimit(1)
            Text(fill(card.line2)).font(.system(size: 13, weight: .heavy)).lineLimit(1)
            Text(fill(card.line3)).font(.system(size: 10.5, weight: .semibold)).opacity(0.85).lineLimit(1)
        }
        .padding(.horizontal, 11).padding(.vertical, 8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 15).fill(Color.white.opacity(card.urgent ? 0.24 : 0.16)))
        .foregroundStyle(.white)
    }
}

// MARK: Signed out and first load

struct SignedOutView: View {
    let family: WidgetFamily
    var body: some View {
        switch family {
        case .accessoryCircular:
            ZStack { AccessoryWidgetBackground(); Text("P").font(.system(size: 22, weight: .heavy)) }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 0) {
                Text("PACTARA").font(.system(size: 10.5, weight: .heavy)).opacity(0.9)
                Text("Sign in to see your day").font(.system(size: 13, weight: .heavy)).lineLimit(2)
            }.frame(maxWidth: .infinity, alignment: .leading)
        default:
            VStack(alignment: .leading, spacing: 0) {
                (Text("P").foregroundColor(.pPurple) + Text("actara").foregroundColor(.pInk)).font(.system(size: 13, weight: .heavy))
                Text("Sign in to see your day").font(.system(size: 13, weight: .bold)).foregroundStyle(Color.pInk).padding(.top, 30)
                Spacer(minLength: 0)
                Pill(button: WidgetButton(label: "Sign in", kind: "p", icon: "none", action: .open(url: "pactara://login")), full: family == .systemSmall)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            .padding(13)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

struct LoadingView: View {
    let family: WidgetFamily
    var body: some View {
        switch family {
        case .accessoryCircular: AccessoryWidgetBackground()
        case .accessoryRectangular: RoundedRectangle(cornerRadius: 15).fill(Color.white.opacity(0.16))
        default:
            VStack(alignment: .leading, spacing: 8) {
                RoundedRectangle(cornerRadius: 6).fill(Color.pSkel).frame(width: 40, height: 10)
                RoundedRectangle(cornerRadius: 6).fill(Color.pSkel).frame(width: 70, height: 30)
                RoundedRectangle(cornerRadius: 6).fill(Color.pSkel).frame(width: 110, height: 10)
                Spacer(minLength: 0)
                Capsule().fill(Color.pSkel).frame(height: 30)
            }
            .padding(13)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}
