import AppIntents
import WidgetKit

// MARK: Edit Widget: crew picker

struct CrewEntity: AppEntity {
    let id: String
    let name: String
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Crew"
    static var defaultQuery = CrewQuery()
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

/// Crews come from the last payload the widget fetched (the app has to have loaded once).
struct CrewQuery: EntityQuery {
    func entities(for identifiers: [CrewEntity.ID]) async throws -> [CrewEntity] {
        try await suggestedEntities().filter { identifiers.contains($0.id) }
    }
    func suggestedEntities() async throws -> [CrewEntity] {
        var crews = WidgetStore.cached()?.payload.crews ?? []
        if crews.isEmpty, let fresh = try? await WidgetAPI.today(groupId: nil) { crews = fresh.crews }
        return crews.map { CrewEntity(id: $0.id, name: $0.name) }
    }
    func defaultResult() async -> CrewEntity? { nil }
}

struct SelectCrewIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Crew"
    static var description = IntentDescription("Pick which crew the widget shows.")
    @Parameter(title: "Crew") var crew: CrewEntity?
}

// MARK: Interactive buttons (run without opening the app)

struct AteItIntent: AppIntent {
    static var title: LocalizedStringResource = "Ate it"
    static var openAppWhenRun = false
    @Parameter(title: "Plan") var slug: String
    @Parameter(title: "Meal") var slot: String
    @Parameter(title: "Day") var eatenOn: String

    init() {}
    init(slug: String, slot: String, eatenOn: String) {
        self.slug = slug
        self.slot = slot
        self.eatenOn = eatenOn
    }

    func perform() async throws -> some IntentResult {
        _ = try? await WidgetAPI.request("/api/public/widget/meal-eaten", method: "POST", body: ["slug": slug, "slot": slot, "eatenOn": eatenOn])
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

struct NudgeIntent: AppIntent {
    static var title: LocalizedStringResource = "Nudge"
    static var openAppWhenRun = false
    @Parameter(title: "Crew") var groupId: String
    @Parameter(title: "Members") var userIds: [String]

    init() {}
    init(groupId: String, userIds: [String]) {
        self.groupId = groupId
        self.userIds = userIds
    }

    func perform() async throws -> some IntentResult {
        _ = try? await WidgetAPI.request("/api/public/widget/nudge", method: "POST", body: ["groupId": groupId, "userIds": userIds])
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}
