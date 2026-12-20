/**
 * One-time feature intro sheets (new version only), keyed by id. Pure rules;
 * "seen" lives in profiles.feature_intros_seen (via RPC) with a per-account
 * localStorage fallback.
 */
export const WORKOUT_MATCH_INTRO = "workout-match-2026-12";
export const INSTAGRAM_IMPORT_INTRO = "instagram-import-2026-12";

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
