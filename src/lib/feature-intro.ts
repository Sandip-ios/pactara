/**
 * One-time feature intro sheets (new version only), keyed by id. Pure rules;
 * "seen" lives in profiles.feature_intros_seen (via RPC) with a per-account
 * localStorage fallback.
 */
export const NEW_IN_PACTARA_INTRO = "new-in-pactara-2026-12";
/** Opened from Settings > Help and marked seen by opening /match; no longer opens on Home by itself. */
export const WORKOUT_MATCH_INTRO = "workout-match-2026-12";

/** The only intro Home opens by itself: one sheet covering the new Discover and reel import. */
export const HOME_INTROS = [NEW_IN_PACTARA_INTRO] as const;

/**
 * The intros this member's Home may open. Only members whose Discover shows meals get one:
 * nothing while the meal flag is still loading, and nothing when it is off.
 */
export function homeIntrosFor(introIds: readonly string[], meals: { enabled: boolean; ready: boolean }): readonly string[] {
  return meals.ready && meals.enabled ? introIds : [];
}

export type NewInPactaraButton = "main" | "second" | "close";

/** Bottom buttons wait 350 ms after a page change, so a double tap on Next cannot open the import. */
export function newInPactaraButtonBlocked(pageChangedAt: number | null, now: number): boolean {
  return pageChangedAt !== null && now >= pageChangedAt && now - pageChangedAt < 350;
}

/**
 * What a press does on the two-page sheet. Only Next keeps it open; everything else closes it
 * and marks it seen: Skip, X or a swipe down ("close"), Import a reel and Open Discover.
 */
export function newInPactaraPress(page: 0 | 1, button: NewInPactaraButton): { seen: boolean; then?: "import" | "discover" } {
  if (button === "close") return { seen: true };
  if (page === 0) return button === "main" ? { seen: false } : { seen: true };
  return { seen: true, then: button === "main" ? "import" : "discover" };
}

/** The intro video plays only with motion allowed and a connection that is not data-saving or 2g. */
export function introVideoAllowed(c: { reducedMotion: boolean; saveData?: boolean | undefined; effectiveType?: string | undefined }): boolean {
  if (c.reducedMotion || c.saveData === true) return false;
  return c.effectiveType !== "2g" && c.effectiveType !== "slow-2g";
}

export function featureIntroLocalKey(userId: string, introId: string): string {
  return `feature-intro-seen:${introId}:${userId}`;
}

export type FeatureIntroState = {
  version: "new" | "classic" | string | null | undefined;
  /** profiles.feature_intros_seen */
  seenOnProfile: readonly string[] | null | undefined;
  /** localStorage fallback for this account */
  seenLocally: boolean;
  /** Something else (launch screen, paywall, sheet, What's new) is on screen. */
  overlayUp: boolean;
};

export function shouldShowFeatureIntro(s: FeatureIntroState, introId: string): boolean {
  if (s.version !== "new") return false;
  if (s.seenLocally) return false;
  if (!s.seenOnProfile) return false; // not loaded yet: never guess
  if (s.seenOnProfile.includes(introId)) return false;
  return !s.overlayUp;
}

/** First eligible intro in priority order; one queue decision per Home visit. */
export function firstFeatureIntroToShow(
  introIds: readonly string[],
  state: Omit<FeatureIntroState, "seenLocally">,
  locallySeenIds: readonly string[],
): string | null {
  return introIds.find((introId) => shouldShowFeatureIntro({ ...state, seenLocally: locallySeenIds.includes(introId) }, introId)) ?? null;
}

/** Opening the feature on your own counts as seeing its intro. */
export const INTRO_FOR_PATH: Readonly<Record<string, string>> = { "/match": WORKOUT_MATCH_INTRO };
