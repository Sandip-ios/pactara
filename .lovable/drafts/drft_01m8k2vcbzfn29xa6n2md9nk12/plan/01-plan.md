# Phase 7, part 1A: new signup, shared steps

## Rollout gate
- New switch `new_signup_enabled`, off by default.
- `/signup` checks the switch. Off: today's classic signup, unchanged. On: the new signup.
- Invite links behave as today in both modes: the person joins the invited crew. In part 1A the step after Photo is "join the invited crew" for invitees, or a temporary handoff for everyone else until part 1B adds the crew choice.
- Accounts made through the new signup are set to the new app version, with the first-open flow marked as already done, so it never shows.

## Steps and progress bar
```text
Welcome -> Name -> Username -> Birthday -+-> (18+)   Privacy -> Email+password -> Photo
                                          +-> (13-17) Teen private -> Email+password -> Photo
                                          +-> (<13)   Too young (Go back = Birthday)
```
- The progress bar counts the real steps on this person's path. Adults have 6 steps after Welcome: Name, Username, Birthday, Privacy, Email+password, Photo. Teens see "Teen private" in place of Privacy. The part 1B crew step will be added to the count later.
- Under 13: no account is created and nothing is saved. Go back returns to Birthday.

## Reused vs built
Reused:
- PickUsernameScreen, PickBirthdayScreen (with its Why we ask sheet) and PickPrivacyScreen. Each gets a "signup" mode where Continue hands back the value and does not save it.
- PickPrivacyScreen's signup copy: the subtitle and note from the brief, no "Like before" badge, Private picked by default.
- First-open shell styles: header with chevron and 5px progress bar, 36px/800 titles, pinned Continue, safe areas.
- NewSheet for the photo sheet, the existing avatar upload, and the NewAvatarFallback silhouette.
- Existing login screen (with email prefilled for "Log in instead"), plus the /terms and /privacy pages.

Built:
- Welcome (AuthStart), Name, SignupTooYoung, SignupTeenPrivate, Email and password (all error states, plus the offline toast with Try again), Photo, Photo sheet and Looking good.
- One new-signup flow that holds the answers and the resume point.

## Carrying and saving pre-account choices
- Name, username, birthday and privacy are kept in the flow's memory. They are also kept in session storage, so a reload before the account exists doesn't lose them. Passwords are never stored.
- At Email and password: create the account, then right away save the name, username, birthday and privacy using the same saves the first-open flow uses. The username is checked again at save time. If someone took it meanwhile, the person goes back to the Username step with the taken state and suggestions shown, and the account stays.
- Teens: their birthday is saved, and the existing database rule forces their account private.
- Email confirmation: I'll check how the classic signup handles it today and do the same, so the account can be saved right away.

## Resume
- After the account exists, a resume marker for the new signup is saved on the account. Reopening the app goes to the first unfinished step: a taken username, then Photo. Photo is done once the person adds a photo or taps Skip.
- Classic signup's resume is left as it is.

## Missing pieces (no fakes)
- Crop editor: none exists in the app, so "Edit" is left off the Looking good screen.
- Bio editor: one exists on the new Edit profile page. The "Add a bio, Optional" row opens it, and coming back returns to Looking good. If you would rather keep people inside signup, I'll leave the row off.
- Take a photo: there's no native camera plugin. The row uses the phone's built-in camera picker, the same one the new post picker already uses, so it works on iPhone with no App Store build.

## Not touched
Classic signup, the current-member first-open flow, billing, paywall and classic copy.

## Technical details
- Migration: insert `app_flags('new_signup_enabled', false)`. Add a `get_signup_flags()` security-definer function that signed-out visitors can call. It returns only this flag, because `app_flags` is readable only by signed-in members.
- Migration: add `profiles.signup_flow` and `profiles.signup_step` (nullable) to drive resume.
- Pick*Screen: add an optional `mode: 'signup'` along with `value/onSubmit` props. The first-open behavior stays the default.
- New `src/lib/new-signup.ts` (pure): steps for each age, progress fraction, age band (<13, 13–17, 18+), email and password checks, error mapping (already registered, too short, offline), and the resume step.
- New `src/components/redesign/signup/*`, branched in `src/routes/signup.tsx` by the flag.
- Login gets an `?email=` prefill.
- Settings for new accounts: `app_version='new'`, `new_version_enabled=true`, `new_version_seen_at=now()`, `privacy_chosen_at` when chosen.

## Test plan
- Unit tests in `new-signup.ts`: age bands at the 13 and 18 birthdays, step lists and progress for adults and teens, email and password rules (error shows only after blur or a Continue attempt), error mapping, resume step choice.
- iPhone WebKit checks at 390x844 and 375x667, against the draft's own data only: flag off shows classic; adult path; teen path; under 13 creates no account; email already used then "Log in instead"; short password; offline then Try again; username taken at save; photo add and skip; resume after closing.
- Temporary accounts are deleted afterwards, and the flag is set back to off.
