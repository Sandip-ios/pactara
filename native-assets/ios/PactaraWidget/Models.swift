import Foundation

// Mirrors WidgetPayload in src/lib/widget-state.ts. The server decides every
// state and string; this file only decodes it.

struct WidgetFace: Codable, Hashable {
    let name: String
    let avatarUrl: String?
    let color: String
    let `in`: Bool
}

enum WidgetAction: Codable, Hashable {
    case open(url: String)
    case ateIt(slug: String, slot: String, eatenOn: String)
    case nudge(groupId: String, userIds: [String])

    private enum K: String, CodingKey { case type, url, slug, slot, eatenOn, groupId, userIds }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: K.self)
        switch try c.decode(String.self, forKey: .type) {
        case "ateIt": self = .ateIt(slug: try c.decode(String.self, forKey: .slug), slot: try c.decode(String.self, forKey: .slot), eatenOn: try c.decode(String.self, forKey: .eatenOn))
        case "nudge": self = .nudge(groupId: try c.decode(String.self, forKey: .groupId), userIds: try c.decode([String].self, forKey: .userIds))
        default: self = .open(url: (try? c.decode(String.self, forKey: .url)) ?? "pactara://home")
        }
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: K.self)
        switch self {
        case .open(let url): try c.encode("open", forKey: .type); try c.encode(url, forKey: .url)
        case .ateIt(let slug, let slot, let eatenOn): try c.encode("ateIt", forKey: .type); try c.encode(slug, forKey: .slug); try c.encode(slot, forKey: .slot); try c.encode(eatenOn, forKey: .eatenOn)
        case .nudge(let groupId, let userIds): try c.encode("nudge", forKey: .type); try c.encode(groupId, forKey: .groupId); try c.encode(userIds, forKey: .userIds)
        }
    }
}

struct WidgetButton: Codable, Hashable {
    let label: String
    /// p, soft, o, g, w
    let kind: String
    /// cam, play, check, bell, none
    let icon: String
    let action: WidgetAction
}

struct SmallBottom: Codable, Hashable {
    let type: String // button | crew | tomorrow
    let button: WidgetButton?
    let faces: [WidgetFace]?
    let text: String?
    let textColor: String?
    let textSize: Double?
    let textGap: Double?
    let title: String?
}

struct SmallCard: Codable, Hashable {
    let bg: String
    let fg: String
    let tag: String
    let tagColor: String
    let big: String
    let bigColor: String
    let emoji: String
    let sub: String
    let mid: String?
    let bottom: SmallBottom
}

struct MediumHeadRight: Codable, Hashable {
    let type: String // text | faces | none
    let text: String?
    let faces: [WidgetFace]?
}

struct MediumBlock: Codable, Hashable {
    let type: String // workout | meal | sep | headline | crew | rest | welcome
    let title: String?
    let meta: String?
    let button: WidgetButton?
    let pct: Double?
    let top: Double?
    let text: String?
    let sub: String?
    let faces: [WidgetFace]?
    let count: String?
}

struct MediumFooterLeft: Codable, Hashable {
    let type: String // faces | link | text | button
    let faces: [WidgetFace]?
    let label: String?
    let url: String?
    let text: String?
    let button: WidgetButton?
}

struct MediumFooterLink: Codable, Hashable {
    let label: String
    let url: String
}

struct MediumFooter: Codable, Hashable {
    let type: String // strip | bar | none
    let faces: [WidgetFace]?
    let text: String?
    let link: MediumFooterLink?
    let left: MediumFooterLeft?
    let button: WidgetButton?
}

struct MediumHead: Codable, Hashable {
    let left: String
    let color: String
    let chevron: Bool
    let right: MediumHeadRight
}

struct MediumCard: Codable, Hashable {
    let bg: String
    let head: MediumHead
    let blocks: [MediumBlock]
    let footer: MediumFooter
}

struct CircularCard: Codable, Hashable {
    let label: String
    let sub: String
    let progress: Double?
}

struct RectangularCard: Codable, Hashable {
    let line1: String
    let line2: String
    let line3: String
    let urgent: Bool
}

struct WidgetView: Codable, Hashable {
    let state: String
    let url: String
    let small: SmallCard
    let medium: MediumCard
    let circular: CircularCard
    let rectangular: RectangularCard
}

struct WidgetCrewRef: Codable, Hashable {
    let id: String
    let name: String
}

struct WidgetRunningRef: Codable, Hashable {
    let startedAt: String
    let title: String
}

struct WidgetPayload: Codable, Hashable {
    let v: Int
    let serverTime: String
    let timezone: String
    let midnightAt: String
    let reminderAt: String
    let crews: [WidgetCrewRef]
    let groupId: String?
    let view: WidgetView
    let atRiskView: WidgetView?
    let runningView: WidgetView?
    let running: WidgetRunningRef?
}

/// Written by the app (PactaraWidget bridge) while a workout runs on this phone.
struct RunningSnapshot: Codable, Hashable {
    let startedAt: Double // ms since epoch
    let title: String
    let exerciseIndex: Int
    let exerciseCount: Int
    let exerciseName: String

    var startDate: Date { Date(timeIntervalSince1970: startedAt / 1000) }
    var shortLine: String { exerciseCount > 0 ? "Exercise \(exerciseIndex) of \(exerciseCount)" : "" }
    var longLine: String {
        guard exerciseCount > 0 else { return "" }
        return exerciseName.isEmpty ? shortLine : "\(shortLine) · \(exerciseName)"
    }
}

enum Iso {
    static let full: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f }()
    static let plain = ISO8601DateFormatter()
    static func date(_ s: String?) -> Date? {
        guard let s else { return nil }
        return full.date(from: s) ?? plain.date(from: s)
    }
}
