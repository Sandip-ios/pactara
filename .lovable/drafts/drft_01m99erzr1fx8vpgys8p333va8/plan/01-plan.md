# Hide the crew line on post cards

## Goal
Post cards show only the author ("You" / name) and the time, e.g. "5:50 pm". No crew names, no "+N". Check-in cards stay exactly as they are.

## Every place that renders the post header line
- `src/lib/social-post-subline.ts`: `postSubline()` builds "Crew · time" / "Crew +n · time" from `viewerCrews`. This produces "Primrose + José +4 · 5:50 pm".
- `src/components/redesign/post/SocialPostCard.tsx` (line 57): the post card on the Home feed (`HomeSocialFeed.tsx`) and the crew feed (`FeedList.tsx`).
- `src/components/redesign/post/NewOwnPost.tsx` (line 82): the post detail page.
- `src/components/redesign/post/PostTags.tsx` `PostSubline`: prints the line; adds only the tagged "with ..." part, then the text it is given.

Profiles (`NewOwnProfile`, `NewMemberProfile`) show posts as grid tiles with no header line, and Discover has no post cards, so nothing changes there.

## Change
1. `postSubline()` stops adding crew names: crew and "everyone" audiences return just the time.
2. Update `src/lib/__tests__/social-post-subline.test.ts`: one crew, several crews and "everyone" all give just the time.
3. Update the matching note in `src/components/redesign/AGENTS.md`.

Not changed: who can see posts, audience logic, `viewerCrews` loading (still used for report/block context), `social_post_crews` rows, data, migrations, `types.ts`.

## Check-in cards untouched
Check-in cards in `FeedList.tsx` do not use `postSubline` or `PostSubline`; their crew line stays as is.

## Defaults for two small choices
- "Only me" label (seen only by the author, names no crew): keep "Only me · 5:50 pm".
- Tagged people ("with you and Chris ·"): keep; it is not a crew line.

## Verify
Run the subline test, the typecheck and the full suite; at 390px confirm a post shared to several crews shows only the time and a check-in card still shows its crew line.
