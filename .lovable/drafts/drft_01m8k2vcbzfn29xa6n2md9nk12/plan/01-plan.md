# Phase 7 new signup, part 1B: crew choice + Start a crew

Same draft and same `new_signup_enabled` flag, which stays off. Classic signup and the first-open flow stay as they are. Invitees keep today's path: Photo → join their crew → Home.

## Flow after Photo (non-invited only)

```text
Photo → 18 Method ─┬─ Start a crew → 19 Name → 20 Pact length → 21 Members say → 22 Invite → 23 Notifications → Home (new crew)
                   ├─ Join a crew  → existing Find a crew screen (/crews, new version)
                   └─ Not now      → Home (new version)
```

## Method screen: keep all 3 cards
Keeping all three is cleanest. Join a crew opens the existing new-version Crews screen (`/crews`) and its Find a crew section. Not now goes to Home. Both screens only show correctly if the account is already on the new version. Account creation (step 6) sets that, so it holds by the time you reach Method. The first build step checks both in WebKit with a fresh account that has no crews: the empty Find list, ask to join, and an empty Home. If either hits a dead end, I'll report it and hide that card rather than ship it broken.

## Progress per path
- Adult, Start a crew: Name, Username, Birthday, Privacy, Account, Photo, Method, Crew name, Pact length, Members say, Invite, Notifications (12 steps).
- Teen: the same, with Teen private in place of Privacy (12 steps).
- Join a crew / Not now: the bar ends at Method (7 of 7), then you leave the signup.
- Invitees: unchanged, so no Method step.

## Reuse vs build
- Reused:
  - the 1A standard step layout: progress bar, back chevron, pinned Continue
  - `createGroupForUser`, the same server function classic uses
  - CompanyStep's three reviews: the content moves into an exported constant, wording unchanged
  - classic's custom-days input
  - `contacts.ts`: native contacts plugin, permission handling, `sendInvite`
  - NotifyStep's permission request, moved into a shared helper
  - `usePushPermission` cache refresh
- Built: the Method, Crew name, Pact length, Members say (restyled), Invite and Notifications screens inside NewSignupFlow, plus extended pure step rules in `src/lib/new-signup.ts`.

## How the crew is created
- The crew is created when you leave Pact length. It goes through `createGroupForUser` with the name, emoji 🔥, the chosen duration, daily frequency and kind group.
- No discoverable value is passed, so `discoverableOnCreate` applies the default for new-version owners: discoverable.
- Creating the crew before Invite means the invite screen has a real link.
- A crew id made in the browser is kept for this signup. A retry or double tap reuses it, so a second crew is never made.
- "What's it about" saves to `groups.about` (capped at 120 characters, as today). "Your goal in this crew" saves to `group_members.personal_goal`. Both are optional.
- If you go back to Name or Pact length after the crew exists, the crew is updated through `renameGroup` / `updateGroupCommitment` instead of being created again.

## What exists today
- **Custom duration:** classic has a "custom" option with a days input (1–365). The dashed card reuses it: tap it to show the days field.
- **Contacts:** a native contacts plugin exists, with permission handling (limited or full access, open Settings). On the web it returns no list.
- **"Already on Pactara":** nothing matches contacts to accounts today. I won't fake that section; only "From your contacts" ships, and only on native with permission. On web, or with permission denied, the screen shows only Copy link, Share and Continue/Skip.
- **SMS invites:** `sendInvite` opens the phone's message/share sheet with the crew link, as classic does. It doesn't send in the background. "Invited" marks a contact you opened the sheet for, and the button reads "Continue (N invited)".
- **Push:** permission can be requested from this screen with the existing logic (Firebase Messaging on native, the browser prompt on web). "Turn on notifications" asks, then continues whatever you answer. "Not now" skips.
- **Invite link:** `https://pactara.lovable.app/join/<crewId>`, same as classic. Copy link uses the clipboard; Share uses the native share sheet, or the web share sheet with copy as a fallback.

## Notifications sample rows
The first row reads "{crew} · now · {first invited contact's first name, or Kemi} just checked in. 1 of 3 in today." The two other rows are invented samples in the same style. All three are illustrative and static.

## Resume
The saved resume step can be method, crew-name, pact, members, invite or notify, stored for each account together with the created crew id. Reopening after the crew exists lands on the saved step with that crew. If the crew id is lost, you land on Method.

## Screen rules
- Method: the whole card is tappable; there's no Continue button.
- Crew name: Continue is disabled until there's a name. The screen scrolls at 375x667 with Continue pinned.
- Pact length: 30 days is preselected. With custom, Continue is disabled until the days are valid.
- Members say: the list scrolls with Continue pinned.
- Invite: titled "Invite friends to {crew name}". Skip for now goes to Notifications.
- Every Start a crew path ends at Home with the new crew selected (`/home?group=<id>`).

## Technical details
- `NewSignupStep` gains `method | crew-name | pact | members | invite | notify`, and `signupSteps(band, path)` takes a path: `'crew' | 'exit' | 'invited'`.
- `requestPushPermission()` moves to a shared helper, and classic NotifyStep calls it with identical behavior. If classic must not change at all, I'll duplicate the helper instead.
- The reviews become a shared `EARLY_MEMBER_REVIEWS` constant that both CompanyStep and the new screen read.
- No schema change.

## Tests
- Unit tests:
  - step order and progress for each path and age band
  - resume mapping
  - pact duration: 30, 60, 90, and custom 1–365, with invalid input blocked
  - "Continue (N invited)" wording
  - the sample notification name
- WebKit QA at 2x (390x844, plus 375x667 for Crew name), with the flag on temporarily and throwaway accounts. Screenshots go to public/qa: ns-16-method, ns-17-crew-name, ns-18-crew-name-se, ns-19-pact, ns-20-pact-custom, ns-21-members, ns-22-invite, ns-23-notify, ns-24-home-new-crew, ns-25-find-crew-new-member, ns-26-home-not-now. The QA run checks:
  - enabled buttons render purple, checked through the computed color
  - a double tap creates exactly one crew
  - reloading on Invite resumes there
  - an invitee still skips Method
- Afterwards: the full test suite and typecheck, test accounts and crews deleted, flag back off, nothing published.
