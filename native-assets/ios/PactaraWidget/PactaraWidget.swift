import SwiftUI
import WidgetKit

struct PactaraWidgetEntryView: View {
    @Environment(\.widgetFamily) var family
    let entry: PactaraEntry

    var body: some View {
        content.containerBackground(for: .widget) { background }
    }

    @ViewBuilder var content: some View {
        switch entry.kind {
        case .loading: LoadingView(family: family)
        case .signedOut: SignedOutView(family: family).widgetURL(URL(string: "pactara://login"))
        case .ready:
            if let view = entry.view {
                switch family {
                case .systemSmall: SmallWidgetView(entry: entry, card: view.small).widgetURL(SmallWidgetView.url(view))
                case .accessoryCircular: CircularWidgetView(entry: entry, card: view.circular).widgetURL(URL(string: view.url))
                case .accessoryRectangular: RectangularWidgetView(entry: entry, card: view.rectangular).widgetURL(URL(string: view.url))
                default: MediumWidgetView(entry: entry, card: view.medium).widgetURL(URL(string: view.url))
                }
            } else {
                LoadingView(family: family)
            }
        }
    }

    @ViewBuilder var background: some View {
        switch family {
        case .accessoryCircular, .accessoryRectangular: Color.clear
        default:
            if entry.kind == .ready, let view = entry.view {
                Color(hex: family == .systemSmall ? view.small.bg : view.medium.bg)
            } else {
                Color.white
            }
        }
    }
}

struct PactaraWidget: Widget {
    let kind = "PactaraWidget"
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: kind, intent: SelectCrewIntent.self, provider: PactaraProvider()) { entry in
            PactaraWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("Pactara")
        .description("Today's workout, your crew and your streak.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
        .contentMarginsDisabled()
    }
}

@main
struct PactaraWidgetBundle: WidgetBundle {
    var body: some Widget {
        PactaraWidget()
    }
}
