# Running Pactara as an iOS app

Pactara is wrapped with [Capacitor](https://capacitorjs.com). The iOS app is a
thin native shell that loads the live web build from
`https://pactara.lovable.app`. UI/content changes published from Lovable ship
to installed apps instantly — App Store resubmission is only needed when the
native shell itself changes (new plugins, icon, entitlements).

## Requirements

- macOS with **Xcode 15+**
- An **Apple Developer account** ($99/year)
- A **Firebase project** (free) for iOS push delivery via FCM
- The Pactara web app **published** (already at `pactara.lovable.app`)

---

## Push notifications (FCM + APNs)

The backend sends push via **Firebase Cloud Messaging (FCM)**. FCM bridges to
APNs for iOS, so you upload one APNs Auth Key to Firebase and the backend
speaks only FCM.

### 1. Firebase project setup (one time)

1. Create/open a Firebase project at <https://console.firebase.google.com>.
2. Add an iOS app with bundle ID **`app.pactara`**. Download the generated
   `GoogleService-Info.plist` — you'll add it to Xcode below.
3. In **Project settings → Cloud Messaging → Apple app configuration**,
   upload your **APNs Authentication Key (.p8)** along with the Key ID and
   Team ID.
4. In **Project settings → Service accounts**, click **Generate new private
   key**. This downloads a JSON file (the service-account credentials). Open
   it, copy the **entire JSON contents**, and save it into Lovable as the
   secret named `FIREBASE_SERVICE_ACCOUNT_JSON` (the app requests this
   automatically — a secure form opens; paste the JSON exactly as it is in
   the file).

### 2. Xcode setup (one time)

```bash
bun install
npx cap add ios
npx cap sync ios
npx cap open ios
```

In Xcode:

1. **App target → Signing & Capabilities**
   - Set your **Team** (Apple Developer account)
   - Bundle Identifier: `app.pactara`
   - **+ Capability → Push Notifications**
   - **+ Capability → Background Modes → Remote notifications**
     1a. **Info.plist — camera & microphone permissions** (required for check-in video)

   Open `ios/App/App/Info.plist` and add these keys inside the top-level `<dict>`.
   Without them iOS strips `navigator.mediaDevices` and the camera screen shows
   "Camera not supported on this device."

   ```xml
   <key>NSCameraUsageDescription</key>
   <string>Pactara uses the camera so you can record your daily check-in video.</string>
   <key>NSMicrophoneUsageDescription</key>
   <string>Pactara uses the microphone to record audio with your check-in video.</string>
   <key>NSPhotoLibraryAddUsageDescription</key>
   <string>Pactara saves your check-in video to your photo library when you choose to.</string>
   ```

   The native check-in screen uses the system camera app (via a `capture`
   file input), which requires `NSCameraUsageDescription` and
   `NSMicrophoneUsageDescription` to be present or iOS will silently refuse
   to launch it.

2. Drag **`GoogleService-Info.plist`** (from step 1) into
   `ios/App/App/`. Check "Copy items if needed" and add it to the App target.
3. Open `ios/App/App/AppDelegate.swift` and initialize Firebase plus the
   notification bridge:

   ```swift
   import UIKit
   import Capacitor
   import FirebaseCore

   @UIApplicationMain
   class AppDelegate: UIResponder, UIApplicationDelegate {
       var window: UIWindow?

       func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
           if FirebaseApp.app() == nil {
               FirebaseApp.configure()
           }
           return true
       }

       func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
           NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
       }

       func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
           NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
       }

       func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any], fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
           NotificationCenter.default.post(name: Notification.Name("didReceiveRemoteNotification"), object: completionHandler, userInfo: userInfo)
       }
   }
   ```

   If your generated file already has the `AppDelegate` class, add only the
   `import FirebaseCore`, `FirebaseApp.configure()` block, and the three
   notification methods inside that existing class.

4. Drop the Pactara app icon into
   `ios/App/App/Assets.xcassets/AppIcon.appiconset` (source at
   `public/pactara-icon.png`).
5. Plug in your iPhone, select it as the run destination, press ▶.

After sign-in the app requests notification permission, obtains an FCM token
via `@capacitor-firebase/messaging`, and calls the `saveFcmToken` server
function to store it against the signed-in user. From that point, the
morning-ritual cron and teammate nudges deliver to the device.

### How it fits together

```
iOS device  →  FCM token  →  saveFcmToken()  →  public.fcm_tokens
                                                         │
Cron / nudge  →  sendFcm()  →  FCM HTTP v1  →  APNs  →  iPhone
```

`src/lib/fcm.server.ts` handles OAuth against the service-account JSON and
POSTs to the FCM HTTP v1 endpoint. Both `nudgeUser` (in
`src/lib/push.functions.ts`) and the hourly cron
(`src/routes/api/public/hooks/morning-ritual-reminder.ts`) send to Web Push
and FCM in parallel, so browsers and phones both get pings.

---

## Every subsequent build

Only re-run these when the native shell config changes (plugin added, icon
changed, etc.):

```bash
npx cap sync ios
npx cap open ios
```

Web-only changes need nothing on your Mac — publish from Lovable and the app
picks them up on next launch.

## Native build 1.6: check-in camera with live filters

Build 1.6 adds the local plugin `native-plugins/pactara-camera`
(`@pactara/camera`, registered as `PactaraCamera`). In the new version of the
app the check-in camera then runs natively: AVFoundation camera, Apple's own
person cutout (Vision), the filters drawn with Core Image on Metal behind a
see-through web view, and the clip recorded with the filter baked in. The web
app draws the controls on top and sends the clip straight to the post screen.

Nothing changes for anyone until both halves are live: the published web app
only uses the native camera when the installed build ships the plugin. Builds
up to 1.5, Android, browsers and the classic version keep today's web camera
and review step. So it is safe to publish the web app first and ship 1.6 to
TestFlight afterwards.

Native 1.6.1 turns camera video stabilization off: automatic cinematic stabilization delayed each preview frame by about half a second.

### Steps on José's Mac

1. **Get the code.** Download or pull the project so that
   `native-plugins/pactara-camera/` is there (it must contain `Package.swift`,
   `PactaraCamera.podspec` and
   `ios/Sources/PactaraCameraPlugin/Resources/BebasNeue-Regular.ttf`).
2. **Install and sync.**

   ```bash
   npm install
   npx cap sync ios
   ```

   Sync must report **15 plugins**, including `@pactara/camera`. If it reports
   14, `includePlugins` in `capacitor.config.ts` is missing `"@pactara/camera"`:
   add it and sync again.
3. **Info.plist.** Open `ios/App/App/Info.plist` and check both keys are still
   there (they were added for the web camera in step 1a above; add them if
   missing, keep every other key):

   ```xml
   <key>NSCameraUsageDescription</key>
   <string>Pactara uses the camera so you can record your daily check-in video.</string>
   <key>NSMicrophoneUsageDescription</key>
   <string>Pactara uses the microphone to record audio with your check-in video.</string>
   ```

   No new capability, entitlement or framework has to be added by hand: the
   plugin only uses system frameworks (AVFoundation, Vision, Core Image,
   Metal) and links them itself.
4. **Version.** `npx cap open ios`, select the blue **App** project → **App**
   target → **General**. Set **Version** to `1.6` and **Build** to `1`. Set the
   same version and build on the widget, share and notification extension
   targets.
5. **Build to your own iPhone first** (Product → Run with the phone selected;
   the Simulator has no camera). The first build compiles the new Swift
   package; if Xcode shows "Missing package product PactaraCamera", use
   File → Packages → Reset Package Caches and build again.
6. Run the phone checks below, then Product → Archive and upload as usual.

### What the plugin does

- `start` asks for camera and microphone access, starts the front camera at
  1080 x 1920, 30 fps, and puts the camera picture behind the web view. The web
  view is made see-through only while the camera is on; `stop` (leaving the
  screen, a finished clip, a page reload) makes it solid white again.
- Filters: None, Solid, Outline, Inset (cream until a color is picked), Stack
  (7 rows). The word is Bebas Neue (bundled in the plugin under the SIL Open
  Font License), fitted to 77% of the frame width, stretched 1.8x, centered
  22% from the top. Behind the person the picture is blurred sideways and
  darkened to 55%; the person is drawn sharp on top. When the person would
  hide more than 35% of the word, the word goes in front with the picture
  darkened by 30%.
- Recording: H.264 at about 10 Mbps with AAC sound, exactly the frames the
  preview shows, 5 seconds, saved as MP4 in the app's temporary folder and
  removed once the app has read it.
- The cutout uses Vision's balanced quality. The accurate quality is timed
  once in the background and only used for recording on phones where it fits
  in a 30 fps frame; on a phone that cannot keep up even with balanced, the
  cutout is refreshed every other frame.

### Not tested yet (cannot be run outside Xcode)

None of the Swift in `native-plugins/pactara-camera` has been compiled or run:
it was written against the Capacitor 8 sources in `node_modules` and checked
for syntax only. Expect that a compile error or two may need fixing on the
first build. Send the exact Xcode error text and it can be fixed here.

Check on the phone, signed in as a member on the new version, with the web app
published:

1. **It builds.** `npx cap sync ios` lists 15 plugins and Xcode builds with no
   errors in `PactaraCameraPlugin`.
2. **It switches on.** Check in → the camera opens with the new row (red
   record button in the middle, filter circles beside it), not the old screen
   with "Tap to record 5 seconds". First time: iOS asks for the camera, then
   the microphone.
3. **Picture.** Front camera, mirrored like a mirror, sharp, upright, filling
   the screen with no white or black bars and no stretched faces. Flip shows
   the back camera, not mirrored.
4. **Controls on top.** X, the pill and flip are visible over the picture and
   respond. Nothing white covers the camera.
5. **Each filter, live.** Swipe the row, swipe the picture, tap a circle. For
   Solid, Outline, Inset and Stack: the word is in Bebas Neue, reads the right
   way round (also on the front camera), sits behind you with a clean edge
   around hair and shoulders, the background is blurred sideways and darker.
   Stack shows 7 rows with the 3rd one filled.
6. **Word in front.** Move close so you cover most of the word: it jumps in
   front of you and stays readable. Step out of the picture: same.
7. **Circles.** The small circles show your own picture with each filter, and
   the word fits inside each circle.
8. **Word sheet.** Tap the word pill → "Your word". Pick a chip, type a word,
   pick a color: the camera behind the sheet updates as you go and stays
   visible (dimmed, not black).
9. **Smoothness.** With a filter on, the preview stays smooth for a minute and
   the phone does not get hot. Note the phone model if it stutters.
10. **Recording.** Tap record: the row hides, the purple ring runs for 5
    seconds, the pill counts down, then the post screen opens with the clip.
    The clip plays with sound, is 5 seconds, shows exactly the filter you saw,
    and is not mirrored differently from the preview.
    Front camera: the recorded check-in looks the same as the preview
    (mirrored), and the filter word reads correctly.
11. **Posting.** Post it. It uploads (expect about 6 to 7 MB, see below), and
    plays in the feed on an iPhone, on an Android phone and in a desktop
    browser.
12. **Back.** On the post screen tap Back: "Discard this clip?" then the
    camera opens again and works. X on the camera returns to where you
    started, and the rest of the app looks normal (white, not see-through).
13. **Interruptions.** While the camera is open: lock the phone and unlock,
    switch apps and return, take a phone call. The picture comes back. If it
    happens while recording you get "Recording stopped" and can record again.
14. **Permissions.** Turn the camera off for Pactara in iOS Settings: the
    screen explains and "Open Settings" works; turning it back on and
    returning starts the camera. Turn only the microphone off: the clip
    records without sound.
15. **Show-once tips.** On a phone that has not seen them: the "New: Filters"
    sheet with a before and after of your own picture, the "Tap to change the
    word" tip and the "Swipe to try a filter" reminder. On a phone that saw
    them on the old review step they do not come back.
16. **Old path still works.** In the classic version, and on an iPhone still
    on 1.5, the check-in uses the old camera and review step exactly as before.
17. **New post from Recents.** New post → tap a photo and a video in Recents:
    both load into the preview and post. (Build 1.6 also ships the updated
    `native-plugins/pactara-photo-library`, whose new `readFile` hands the
    picked file to the app in pieces. Videos export as H.264 MP4 with the
    1920x1080 preset and network-use optimization, avoiding a much slower
    full-quality 4K re-encode. On 1.5 and older a Recents tap opens the
    Library picker instead, and Camera uses the phone's own camera.)
18. **Native camera clip.** Check in with the native camera: the recorded clip
    (with a filter) loads on the notes screen and posts. (The clip reaches the
    app through `readFile` in `native-plugins/pactara-camera`, in pieces, and
    the file is deleted after the last piece.)

### Things to know

- **Upload size.** 10 Mbps for 5 seconds is about 6 to 7 MB per check-in; the
  web camera records at about 2 Mbps (about 1.3 MB). The bitrate is a
  parameter of `startRecording` (`bitrate`, in bits per second), so it can be
  lowered from the web app without a new App Store build.
- **HEVC** is available (`codec: "hevc"`) but off: H.264 plays everywhere the
  feed is opened.
- If the native camera fails to start for any reason other than a refused
  permission, the screen falls back to the web camera for that visit.

## Launch screen

The native launch screen must match the web one (white, centered "Pactara"
wordmark). The storyboard, wordmark images and Info.plist keys live in
`native-assets/ios/` — follow `native-assets/ios/README.md` once, then
`npx cap sync ios`. Publish the web app before shipping that native build:
the native splash no longer hides itself on a timer, the web app hides it.

## Submitting to the App Store

1. In Xcode: **Product → Archive**
2. Organizer → **Distribute App → App Store Connect → Upload**
3. Log into [App Store Connect](https://appstoreconnect.apple.com), create
   the app record, add screenshots, description, privacy policy URL, then
   submit for review.

## Known follow-ups (not in this build)

- **Apple Sign In** — App Review requires it if Google Sign In stays. Add a
  Supabase "Apple" provider and an Apple-branded sign-in button.
- **Native camera** — the web `getUserMedia` camera works inside the iOS
  WebView. Swapping to `@capacitor/camera` for higher quality can happen in
  a follow-up.

## Subscriptions (RevenueCat)

Pactara uses RevenueCat for iOS in-app purchases. The Capacitor plugin
(`@revenuecat/purchases-capacitor`) is installed in the web project. When you
add or sync the iOS platform, it pulls in the RevenueCat iOS SDK
automatically.

### RevenueCat dashboard (one time)

1. Create an entitlement called **`premium`** (or update `REVENUECAT_ENTITLEMENT_ID`
   in `src/lib/revenuecat.ts` to match the identifier you created).
2. Create an offering called **`default`** with:
   - `$rc_monthly` → product `pactara_monthly`
   - `$rc_annual` → product `pactara_annual`
3. Copy the **Public SDK key** from RevenueCat → Project settings → API keys
   and set it as `VITE_REVENUECAT_PUBLIC_KEY` in `.env`.

### Xcode setup (one time)

1. After `npx cap add ios`, open the project in Xcode and add the **In-App
   Purchase** capability:
   **App target → Signing & Capabilities → + Capability → In-App Purchase**.
2. Configure your StoreKit products in App Store Connect (or create a local
   StoreKit Configuration file for testing in Xcode).
3. RevenueCat uses StoreKit 2 by default. Add your **In-App Purchase Key** in
   the RevenueCat dashboard so StoreKit 2 purchases can be validated.

### Testing purchases

- Real purchases can only be tested on a physical iOS device or via Xcode
  sandbox on a signed-in Apple ID.
- The web preview will show the paywall UI but cannot complete App Store
  purchases.

## Switching to bundled web assets (offline / no live URL)

Every UI change would then require a new App Store submission — not
recommended for a fast-iterating product. If you ever need it:

1. In `capacitor.config.ts` remove the `server` block and add `webDir: "dist"`.
2. `bun run build && npx cap sync ios`
