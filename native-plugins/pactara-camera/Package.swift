// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "PactaraCamera",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "PactaraCamera",
            targets: ["PactaraCameraPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "PactaraCameraPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "ios/Sources/PactaraCameraPlugin",
            // Bebas Neue (SIL Open Font License) for the filter word.
            resources: [.process("Resources")])
    ]
)
