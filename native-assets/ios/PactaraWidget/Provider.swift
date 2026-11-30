import SwiftUI
import WidgetKit

enum EntryKind: Equatable { case loading, signedOut, ready }

struct PactaraEntry: TimelineEntry {
    let date: Date
    let kind: EntryKind
    let view: WidgetView?
    let avatars: [String: Data]
    let offline: Bool
    let updatedAt: Date?
    let midnight: Date?
    let running: RunningSnapshot?
    let runningStart: Date?

    static func loading(_ date: Date = Date()) -> PactaraEntry {
        PactaraEntry(date: date, kind: .loading, view: nil, avatars: [:], offline: false, updatedAt: nil, midnight: nil, running: nil, runningStart: nil)
    }
    static func signedOut(_ date: Date = Date()) -> PactaraEntry {
        PactaraEntry(date: date, kind: .signedOut, view: nil, avatars: [:], offline: false, updatedAt: nil, midnight: nil, running: nil, runningStart: nil)
    }
}

/// Timeline: a fetch about every 30 minutes, an entry every 5 minutes so the
/// countdown stays right, the switch to "streak at risk" at the member's
/// reminder time or 6 PM, whichever is later, and a fresh fetch just after midnight.
struct PactaraProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> PactaraEntry { .loading() }

    func snapshot(for configuration: SelectCrewIntent, in context: Context) async -> PactaraEntry {
        if let cached = WidgetStore.cached() { return entries(from: cached, offline: false, now: Date()).first ?? .loading() }
        return context.isPreview ? .loading() : await fetchEntries(configuration).first ?? .loading()
    }

    func timeline(for configuration: SelectCrewIntent, in context: Context) async -> Timeline<PactaraEntry> {
        let now = Date()
        let list = await fetchEntries(configuration)
        var refresh = now.addingTimeInterval(30 * 60)
        if let midnight = list.first?.midnight, midnight > now { refresh = min(refresh, midnight.addingTimeInterval(60)) }
        if list.first?.kind == .signedOut { refresh = now.addingTimeInterval(60 * 60) }
        return Timeline(entries: list, policy: .after(refresh))
    }

    private func fetchEntries(_ configuration: SelectCrewIntent) async -> [PactaraEntry] {
        let now = Date()
        guard WidgetStore.token() != nil else { return [.signedOut(now)] }
        do {
            let payload = try await WidgetAPI.today(groupId: configuration.crew?.id)
            let cached = WidgetStore.Cached(payload: payload, fetchedAt: now, avatars: await WidgetAPI.avatars(for: payload))
            WidgetStore.save(cached)
            return entries(from: cached, offline: false, now: now)
        } catch WidgetAPIError.signedOut {
            return [.signedOut(now)]
        } catch {
            if let cached = WidgetStore.cached() { return entries(from: cached, offline: true, now: now) }
            return [.loading(now)]
        }
    }

    private func entries(from cached: WidgetStore.Cached, offline: Bool, now: Date) -> [PactaraEntry] {
        let p = cached.payload
        let reminder = Iso.date(p.reminderAt)
        let midnight = Iso.date(p.midnightAt)
        let snap = WidgetStore.running()
        return (0...6).map { step in
            let date = now.addingTimeInterval(Double(step) * 5 * 60)
            var view = p.view
            if let risk = p.atRiskView, let reminder, date >= reminder { view = risk }
            var runningStart: Date? = nil
            if let snap, let template = p.runningView {
                if view.state != "workout_running" { view = template }
                runningStart = snap.startDate
            } else if view.state == "workout_running" {
                runningStart = Iso.date(p.running?.startedAt)
            }
            return PactaraEntry(date: date, kind: .ready, view: view, avatars: cached.avatars, offline: offline, updatedAt: cached.fetchedAt, midnight: midnight, running: snap, runningStart: runningStart)
        }
    }
}
