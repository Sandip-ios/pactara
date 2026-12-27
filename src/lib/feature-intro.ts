/**
 * One-time feature intro sheets (new version only), keyed by id. Pure rules;
 * "seen" lives in profiles.feature_intros_seen (via RPC) with a per-account
 * localStorage fallback.
 */
export const DISCOVER_INTRO = "new-discover-2026-12";
export const WORKOUT_MATCH_INTRO = "workout-match-2026-12";
export const INSTAGRAM_IMPORT_INTRO = "instagram-import-2026-12";

/** Home shows the first unseen one, one per visit. */
export const HOME_INTROS = [DISCOVER_INTRO, WORKOUT_MATCH_INTRO, INSTAGRAM_IMPORT_INTRO] as const;

/** Accounts created from this moment on never had the old Discover. */
export const DISCOVER_INTRO_CUTOFF = "2026-12-26T17:20:00Z";

/** Only accounts older than the new Discover; an unknown date never shows it. */
export function accountPredatesNewDiscover(createdAt: string | null | undefined): boolean {
  if (!createdAt) return false;
  const at = Date.parse(createdAt);
  return Number.isFinite(at) && at < Date.parse(DISCOVER_INTRO_CUTOFF);
}

/**
 * The intros this member's Home may queue, in order. The Discover intro is left out for newer
 * accounts and for members whose Discover has no meals; while the meal flag is still loading
 * for an account it could apply to, nothing is queued yet (so a later intro never jumps ahead).
 */
export function homeIntrosFor(
  introIds: readonly string[],
  who: { createdAt: string | null | undefined; meals: { enabled: boolean; ready: boolean } },
): readonly string[] {
  if (!introIds.includes(DISCOVER_INTRO)) return introIds;
  const rest = introIds.filter((id) => id !== DISCOVER_INTRO);
  if (!accountPredatesNewDiscover(who.createdAt)) return rest;
  if (!who.meals.ready) return [];
  return who.meals.enabled ? introIds : rest;
}

/** Opening a feature marks its intro seen only when it is not marked yet (no repeat request). */
export function needsMarkSeen(introId: string, seenOnProfile: readonly string[] | null | undefined, seenLocally: boolean): boolean {
  return !seenLocally && !(seenOnProfile ?? []).includes(introId);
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
export const INTRO_FOR_PATH: Readonly<Record<string, string>> = { "/match": WORKOUT_MATCH_INTRO, "/groups": DISCOVER_INTRO };
