# Native build 1.5 (6): app badge, "Can't connect" screen, iPhone widgets

One App Store build with three things. TestFlight already has 1.5 (5), so
this one is **1.5 build 6**. Publish the web app first, then build.

Files: `PactaraWidget/` (the widget extension: `PactaraWidget.swift`,
`Provider.swift`, `Views.swift`, `Models.swift`, `Intents.swift`,
`WidgetStore.swift`, `Info.plist`, `PactaraWidget.entitlements`; the approved
boards are in `PactaraWidget/design/`), `App.entitlements` (now includes the
App Group), the local plugin `native-plugins/pactara-widget`, and
`native-shell/error.html`.

The widget (and the lock screen countdown) turns to "streak at risk" at the
member's daily reminder time or 6 PM, whichever is later, in their time zone:
a 9 AM reminder switches at 6 PM, an 8 PM reminder at 8 PM.

On José's Mac (open Terminal in the project folder):

1. **Get the code and sync.** Run `npm install`, then `npx cap sync ios`,
   then `npx cap open ios`. Sync must report **14 plugins** (15 from build 1.6 on, which adds
   `@pactara/camera`: see "Native build 1.6" in `IOS.md`), including
   `@capawesome/capacitor-badge` and `@pactara/widget`. If it reports 12,
   `includePlugins` in `capacitor.config.ts` is missing those two: add them
   and sync again. Keep `native-plugins/pactara-widget` in the downloaded
   source, like `pactara-photo-library`.
2. **Version.** Select the blue **App** project → **App** target →
   **General**. Set **Version** to `1.5` and **Build** to `6`.
3. **App Group on the app.** **App** target → **Signing & Capabilities** →
   **+ Capability** → **App Groups**. Click **+** and add
   `group.app.pactara` (tick it). Keep every existing capability. If signing
   is manual, add the App Group to the `app.pactara` App ID in the Apple
   Developer site and regenerate the profile. The App Group is also listed in
   `App.entitlements` here; if Xcode's own `App.entitlements` has no
   `com.apple.security.application-groups`, copy that key from ours.
4. **Add the widget extension.** Menu **File → New → Target…** → pick
   **Widget Extension** → **Next**.
   - Product Name: `PactaraWidget`
   - Team: the same team as the App target
   - Untick **Include Live Activity** and **Include Configuration App Intent**
   - Embed in Application: **App**
   - Click **Finish**, then **Don't Activate** when Xcode asks about the
     scheme.
5. **Widget target settings.** Select the **PactaraWidget** target:
   - **General → Minimum Deployments: iOS 17.0** (the widget only; leave the
     App target on iOS 15). Set **Version** `1.5` and **Build** `6` here too.
   - **Signing & Capabilities**: tick **Automatically manage signing**, same
     team (its App ID becomes `app.pactara.PactaraWidget`), then **+
     Capability → App Groups** and tick `group.app.pactara`.
6. **Use our files.** In the left sidebar, open the new `PactaraWidget`
   folder Xcode made. Delete every `.swift` file Xcode put there (Move to
   Trash). Drag all six `.swift` files from `native-assets/ios/PactaraWidget/`
   into that folder; in the dialog tick **Copy items if needed** and only the
   **PactaraWidget** target. Replace the contents of Xcode's
   `PactaraWidget/Info.plist` and `PactaraWidget.entitlements` with ours
   (open ours, select all, copy, paste). Do not add the `design` folder.
7. **Build.** Pick the **App** scheme and your iPhone, **Product → Build**.
   If Xcode says it cannot find `AppIntents` or `WidgetKit`, check step 5's
   iOS 17.0 setting.
8. **Test on a real iPhone (iOS 17 or later).**
   - Run the app, sign in on the new version, check in once. After the posted
     screen, Home offers "Keep your streak on your home screen" once: tap
     **Show me how** and follow the three steps.
   - Add the small and medium widgets to the Home Screen and the circular and
     rectangular ones to the Lock Screen. They should match the boards in
     `PactaraWidget/design/widgets.html` (open it in Safari, add
     `?board=1` … `?board=8`).
   - Long-press the widget → **Edit Widget** → **Crew**: pick another crew
     (only useful if you're in more than one).
   - Tap **Check in**: the app opens on the check-in for that crew. Tap
     **Start**: the plan workout's page opens. Start a workout, leave the app:
     the widget shows IN PROGRESS with a running timer and **Resume**.
   - With a meal plan, tap **Ate it**: the widget updates without opening
     the app. When you're in and a crewmate isn't, tap **Nudge them**: they
     get the usual nudge push (still once per person per day).
   - Turn on Airplane Mode and wait: the widget keeps the last day with
     "Updated <time>". Sign out in the app: the widget shows "Sign in to see
     your day".
   - Badge: get a notification, check the red number on the app icon; open
     the app and read it: the badge clears.
   - Can't connect: turn on Airplane Mode, swipe the app away, open it. You
     see the Pactara wordmark, "Can't connect" and **Try again**; it retries
     once by itself. Turn Airplane Mode off and tap **Try again**.
9. **If something doesn't work:**
   - Widget says "Sign in to see your day" while signed in: the App Group is
     missing or different on one of the two targets (steps 3 and 5). Both must
     tick exactly `group.app.pactara`. Delete the app, run again, open it
     once signed in (that's when it stores the widget key).
   - Widget never leaves the grey placeholder: the phone can't reach
     `https://pactara.lovable.app/api/public/widget/today`, or the web app
     isn't published yet with this build's changes. Publish, then remove and
     re-add the widget.
   - Widget not in the widget gallery: the PactaraWidget target isn't
     embedded in App (step 4), or the phone is on iOS 16 or earlier.
   - The add-widget sheet never shows: it only shows in this build (older
     builds have no widget bridge), on the new version, once per account.
   - Sync reports 12 plugins: see step 1.
   - Still the white screen offline instead of "Can't connect": check
     `npx cap sync ios` copied `native-shell/error.html` (it lives next to
     `index.html` in `ios/App/App/public`) and that `capacitor.config.json`
     there has `"errorPath": "error.html"`.

Before submitting: in App Store Connect, the new build needs no new privacy
answers (the widget reads the same data the app shows and stores a revocable
key on the phone).

# Apple Health workout sync (needs a native rebuild)

Health sync is iPhone only. The app reads workouts, not steps, heart rate,
sleep, routes or other Health records. Nothing from Health counts as a
check-in until the member adds a video and taps Share. Only the posted
workout's source, UUID, type, start time, duration, distance and calories
are saved. Unposted workouts stay on the phone. Health areas are excluded
from analytics autocapture and masked for session recordings.

On José's Mac:

1. Download the latest project code and open Terminal in its folder.
   Run `npm install`, then `npx cap sync ios`, then `npx cap open ios`.
   The project already includes `@capgo/capacitor-health` 8.13.0, compatible
   with Capacitor 8. Keep the existing Capacitor configuration.
   `npx cap sync ios` must report 14 plugins from build 1.5 (6) on (12 before it, 15 from 1.6 on), including
   `@capgo/capacitor-health`. If it reports 9, or the Health plugin is missing,
   then `includePlugins` in `capacitor.config.ts` does not list it: add
   `"@capgo/capacitor-health"` to that array and run `npx cap sync ios` again.
2. In Xcode, select the blue **App** project in the left sidebar, select
   the **App** target, then **Signing & Capabilities → + Capability → HealthKit**.
   Keep all existing capabilities. Do not enable Clinical Health Records
   or background delivery. If signing is manual, enable HealthKit on the
   App ID and regenerate its provisioning profile.
3. Open `ios/App/App/Info.plist` as source code. Inside the top-level
   `<dict>`, add this key (or update its existing value, never duplicate it):

   ```xml
   <key>NSHealthShareUsageDescription</key>
   <string>Pactara reads your workouts so you can check in with them and share their stats with your crew.</string>
   ```

   Do not add `NSHealthUpdateUsageDescription`: this version does not write
   workouts. Although the plugin can save individual health samples, its
   iOS workout API only supports querying workouts. There is no Save Pactara
   workouts to Health switch and no write permission request.
4. Build the **App** scheme and run on a real iPhone. On a new test account,
   make the first video check-in. The Health sheet should open over the
   celebration. Tap **Connect Apple Health** and allow **Workouts** only.
   Finish a Watch workout, or use an app that actually writes its workouts
   to Health. Strava/Nike Run Club must have their own Health sync enabled.
5. On the next day with no Pactara check-in, open Home. Tap **Use**, add a
   video, then Share. Check the crew post's activity, duration, distance,
   calories and source. Sync alone must not create a post or move a streak.
   US phone region uses miles, other regions use kilometres. Missing
   distance/calories are omitted, not filled with invented zeroes.
6. Open **Profile → Apple Health** (the new row below the plan section).
   Test the Show switch and **Open the Health app**. In Health, open
   **Profile → Apps → Pactara** to change read access. iOS deliberately
   does not reveal whether read access was denied: an empty result can
   mean no workouts or denial. Pactara never invents data or repeatedly
   asks for access. Older app builds without this plugin hide Health UI.
7. Before submitting the new App Store build, update **App Privacy** in
   App Store Connect: disclose the posted workout stats as **Health & Fitness**
   data linked to the member's account and used for **App Functionality**,
   not advertising, tracking or data brokerage. Update the privacy policy
   to explain the read-only workout permission, on-device unposted data,
   deliberate sharing with crews, stored posted fields, retention/deletion
   of posted check-ins and account deletion, permission revocation in Health,
   and that turning off Show stops reading but does not delete existing posts.
   Do not claim Pactara cannot read a workout after the member granted access.
   Review the label against every other app data use before submission.

This feature needs both your web publish and this native build. A web
publish alone cannot add the Health plugin to the current App Store app.

---

# iOS launch screen (needs a native rebuild)

These files make the native launch screen identical to the web one
(`src/components/SplashScreen.tsx`): white, "Pactara" wordmark centered,
200×54 pt, Inter 900 44px, letter-spacing −1.2px.

Copy into the Xcode project generated by `npx cap add ios`:

1. `LaunchScreen.storyboard` → replace `ios/App/App/Base.lproj/LaunchScreen.storyboard`.
2. `LaunchWordmark.imageset/` → copy the whole folder into
   `ios/App/App/Assets.xcassets/` (next to `AppIcon.appiconset`).
   The old `Splash.imageset` is no longer used and can be deleted.
3. `ios/App/App/Info.plist`, inside the top-level `<dict>`:

   ```xml
   <key>UIStatusBarStyle</key>
   <string>UIStatusBarStyleDarkContent</string>
   <key>UIUserInterfaceStyle</key>
   <string>Light</string>
   ```

   Dark status-bar icons during launch, and the app never switches to dark
   mode (it has no dark design).
4. `npx cap sync ios` (applies the new splash settings in `capacitor.config.ts`:
   white, no spinner, hidden by the app itself).
5. Build and run. iOS caches launch screens: delete the app from the phone
   (or restart it) before checking the new one.

Order: publish the web app first, then ship this native build. The new web
launch screen hides the native splash itself, so it works with the current
App Store build too (that one still shows its black splash until hidden). The
new native build stops hiding the splash on a timer and relies on the web app
to hide it, so it must not ship before the web publish.

# Shared-workout and shared-plan links open in the app (needs a native rebuild)

`https://pactara.lovable.app/w/<code>` and `/p/<plan>` links (and the
existing `/join/<id>` invite links) open straight in the app once this build
ships. The same Associated Domains capability covers all of them, and also
`/mp/<plan>`, `/meal/<code>` and `/i/<reel>`; nothing extra is needed for any
of these. Until then they
open in Safari, where the page works signed in or out and saving still works.

The web side is already live with a web publish:
`https://pactara.lovable.app/.well-known/apple-app-site-association` lists
`/join/*`, `/w/*`, `/p/*`, `/mp/*`, `/meal/*` and `/i/*` for `44274JYF42.app.pactara`, served as
`application/json` with no redirect. The app already sends every opened link
(`appUrlOpen`, and the link that cold-launched it) to the right screen.

In Xcode:

1. Target **App** → **Signing & Capabilities** → **+ Capability** →
   **Associated Domains**, and add `applinks:pactara.lovable.app`.
   Same thing by hand: merge the `com.apple.developer.associated-domains`
   key from `App.entitlements` (in this folder) into
   `ios/App/App/App.entitlements`. Keep the keys already there
   (`aps-environment` for push); don't replace the file.
2. In the Apple Developer portal, the App ID `app.pactara` must have
   **Associated Domains** turned on (Xcode does this when automatic signing
   is on; with manual signing, regenerate the provisioning profile after).
3. Build and run. Check on a real iPhone: paste a `/w/<code>` link in Notes
   and tap it; it should open Pactara on the shared workout. A `/p/<plan>`
   link should open that plan's page. iOS fetches the
   association file when the app is installed, so delete and reinstall the
   app if it still opens Safari.

Typing the link into Safari's address bar never opens the app (Apple's
rule); tapping it from Messages, Notes, Mail etc. does.

# Share your win: Instagram / Facebook Stories + Save to Photos (needs a native rebuild)

The Share your win screen (after a check-in, from your own feed posts and
from the Home Today card) renders the check-in video, or the photo on older
posts, with the card on the phone. What works before and after this build:

| Button | Current App Store build (after web publish) | After this native build |
| --- | --- | --- |
| Instagram Stories | iPhone share sheet with the MP4 / JPEG (Instagram is in it) | Opens Instagram Stories with the video (or photo) as background and the card as a movable sticker |
| Facebook Stories | Same share sheet (Facebook is in it) | Opens Facebook Stories the same way |
| Save video (Save image on photo posts) | Share sheet; tap **Save Video** / **Save Image** | Saves straight to Photos, toast "Saved to Photos" |
| More | Share sheet with the MP4 | Same |

If the Meta App ID isn't set yet, or Instagram/Facebook isn't installed, the
Stories buttons save the video to Photos, open the app and show "Saved to
Photos. Pick it in your story."

In Xcode:

1. Copy `PactaraShare/PactaraSharePlugin.swift` and
   `PactaraShare/MainViewController.swift` into `ios/App/App/` and add both to
   the **App** target (File → Add Files…, tick "App").
2. Open `ios/App/App/Base.lproj/Main.storyboard`, select the Bridge View
   Controller, and in the Identity inspector set **Class** to
   `MainViewController` (module: App). If the project already has its own
   `CAPBridgeViewController` subclass, don't add a second one: put the
   `bridge?.registerPluginInstance(PactaraSharePlugin())` line into its
   `capacitorDidLoad()`.
3. `ios/App/App/Info.plist`, inside the top-level `<dict>` (merge into an
   existing `LSApplicationQueriesSchemes` array if there is one):

   ```xml
   <key>FacebookAppID</key>
   <string>28899098959786133</string>
   <key>LSApplicationQueriesSchemes</key>
   <array>
     <string>instagram-stories</string>
     <string>facebook-stories</string>
     <string>instagram</string>
     <string>fb</string>
   </array>
   <key>NSPhotoLibraryAddUsageDescription</key>
   <string>Pactara saves your check-in videos and photos to Photos when you tap Save.</string>
   ```
4. Meta App ID `28899098959786133` is already set in `src/lib/meta-config.ts`
   (`META_APP_ID`) and in the Info.plist snippet above (`FacebookAppID`). The
   app sends it as `source_application` for Instagram Stories and as
   `com.facebook.sharedSticker.appID` (plus `source_application`) for Facebook
   Stories. It is public; the app secret is not used anywhere. In the Meta
   developer app, add the iOS platform with bundle ID `app.pactara`.
5. `npx cap sync ios`, build and run on a real iPhone with Instagram and
   Facebook installed: check in with a video → Share your win → Instagram
   Stories should open Instagram's story editor with the video and the card
   sticker; Save video should ask for Photos access once, then save.

# Rich check-in notifications (needs a native rebuild)

When someone in a crew checks in, the push shows their profile photo as the
big icon (with a small Pactara badge in the corner) and a thumbnail of their
video (or photo) on the right, like Instagram or WhatsApp. The server side is
already live with a web publish. Until this build ships, phones keep showing
the plain Pactara icon; nothing breaks.

Files in this folder: `NotificationService/NotificationService.swift` and
`NotificationService/Info.plist`.

In Xcode (open `ios/App/App.xcworkspace`):

1. **Add the extension.** Menu **File → New → Target…** → pick
   **Notification Service Extension** → **Next**.
   - Product Name: `NotificationService`
   - Team: the same team as the App target
   - Language: Swift
   - Embed in Application: **App**
   - Click **Finish**. If Xcode asks "Activate NotificationService scheme?",
     click **Don't Activate** (you keep building the App scheme).
   - Select the new **NotificationService** target → **General** →
     **Minimum Deployments**: set the same iOS version as the App target.
     (Xcode picks the newest iOS by default; if it's higher than the phone's
     iOS, the extension silently never runs.)
2. **Use our files.** In the left sidebar, open the new `NotificationService`
   folder. Replace the contents of its `NotificationService.swift` and
   `Info.plist` with the two files from this folder (open ours, select all,
   copy, paste over Xcode's). Keep the file names and locations Xcode made.
3. **Main app capability.** Select the **App** target → **Signing &
   Capabilities** → **+ Capability** → **Communication Notifications**.
   Keep **Push Notifications** (and everything else already there).
4. **Main app Info.plist.** Open `ios/App/App/Info.plist` and add, inside the
   top-level `<dict>`:

   ```xml
   <key>NSUserActivityTypes</key>
   <array>
     <string>INSendMessageIntent</string>
   </array>
   ```

   If `NSUserActivityTypes` already exists, add the `<string>` line to it
   instead of a second key.
5. **Signing for the extension.** Select the **NotificationService** target →
   **Signing & Capabilities** → tick **Automatically manage signing** and pick
   the same team. Xcode creates its App ID (`app.pactara.NotificationService`)
   and provisioning profile for you. No Firebase or other library is needed
   in the extension.
6. **Test on a real iPhone** (the simulator doesn't get real pushes). Build
   and run the **App** scheme on your phone, allow notifications, lock the
   phone, and have someone in your crew check in with a video. The
   notification should show their photo as the big icon with the small
   Pactara badge, and the video thumbnail on the right. On a check-in with
   no photo or video you get their photo icon without a thumbnail.
7. **If it still shows the plain Pactara icon:**
   - Check the **App** target has **Communication Notifications** under
     Signing & Capabilities (step 3). If it does and it still fails, add the
     same capability to the **NotificationService** target too.
   - Check `NSUserActivityTypes` with `INSendMessageIntent` is in the
     **App** target's `Info.plist` (step 4), not only in the extension's.
   - Check the extension's Minimum Deployments is not higher than the phone's
     iOS (step 1). The photo-style icon needs iOS 15 or later; on older iOS
     you still get the thumbnail.
   - Check the push itself has `"mutable-content": 1` inside `aps`. Every
     check-in push from the server includes it (ask for the server log if in
     doubt). Without it, iOS never runs the extension and shows the plain
     icon.
   - Delete the app from the phone, build and run again (iOS sometimes keeps
     the old notification setup).
   - In **Settings → Notifications → Pactara**, make sure notifications are
     allowed and not set to "Deliver Quietly" or summary only.

# Photo library posts (needs a native rebuild)

New posts use the local `@pactara/photo-library` Capacitor plugin for Recents and a separate photo/video camera. `@capawesome/capacitor-file-picker` alone cannot list the camera roll.

1. Run `npm install`, then `npx cap sync ios`. It must report 14 plugins from build 1.5 (6) on (15 from 1.6 on), including
   `@pactara/photo-library`, `@capawesome/capacitor-file-picker` and `@capgo/capacitor-health`.
   Keep `native-plugins/pactara-photo-library` in the downloaded source. The local package
   ships its Swift Package and podspec; Capacitor sync registers `PactaraPhotoLibrary`.
2. In `ios/App/App/Info.plist`, add (keep existing keys):
   ```xml
   <key>NSPhotoLibraryUsageDescription</key>
   <string>Pactara opens your library so you can post photos and videos.</string>
   <key>NSCameraUsageDescription</key>
   <string>Pactara uses the camera for check-ins and new posts.</string>
   <key>NSMicrophoneUsageDescription</key>
   <string>Pactara records sound with your videos.</string>
   ```
   The camera and microphone keys likely exist already for check-ins.
3. Until this build ships, older App Store builds fall back to the system
   file picker, which also offers the photo library and camera.

4. Build on an iPhone and open New post. Full permission loads the 60 newest
   photos/videos, selects the newest with badge 1 and enables Next. Limited or
   denied permission shows “Allow access to your photos”, Settings and Library.
   Camera offers photo/video capture, independent of the check-in camera.
5. Current App Store builds without `PactaraPhotoLibrary` always show Camera
   then Library. Library and the empty preview synchronously open the file input
   photo picker (multiple only in Select multiple mode); Camera uses capture.
   A web publish can fix this fallback, but Recents requires this native rebuild.
   Confirm permissions, limited access, video export and camera on a real iPhone;
   the Linux sandbox can verify JS native-bridge mocks, not compile UIKit/PhotoKit.
