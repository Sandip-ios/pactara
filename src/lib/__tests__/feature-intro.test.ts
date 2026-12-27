import { describe, expect, it } from "vitest";
import {
  firstFeatureIntroToShow,
  INSTAGRAM_IMPORT_INTRO as INSTAGRAM_ID,
  INTRO_FOR_PATH,
  WORKOUT_MATCH_INTRO as ID,
  shouldShowFeatureIntro,
} from "../feature-intro";

const base = { version: "new", seenOnProfile: [] as string[], seenLocally: false, overlayUp: false };
const queueBase = { version: "new", seenOnProfile: [] as string[], overlayUp: false };
const HOME_INTROS = [ID, INSTAGRAM_ID] as const;

describe("feature intro", () => {
  it("shows for a new-version member who hasn't seen it", () => {
    expect(shouldShowFeatureIntro(base, ID)).toBe(true);
    expect(shouldShowFeatureIntro(base, INSTAGRAM_ID)).toBe(true);
  });
  it("never shows for classic", () => {
    expect(shouldShowFeatureIntro({ ...base, version: "classic" }, ID)).toBe(false);
    expect(shouldShowFeatureIntro({ ...base, version: "classic" }, INSTAGRAM_ID)).toBe(false);
  });
  it("not after seen on the profile or locally", () => {
    expect(shouldShowFeatureIntro({ ...base, seenOnProfile: [ID] }, ID)).toBe(false);
    expect(shouldShowFeatureIntro({ ...base, seenLocally: true }, ID)).toBe(false);
    expect(shouldShowFeatureIntro({ ...base, seenOnProfile: [INSTAGRAM_ID] }, INSTAGRAM_ID)).toBe(false);
    expect(shouldShowFeatureIntro({ ...base, seenLocally: true }, INSTAGRAM_ID)).toBe(false);
  });
  it("not after opening /match (opening marks this intro seen)", () => {
    const opened = INTRO_FOR_PATH["/match"];
    expect(opened).toBe(ID);
    expect(shouldShowFeatureIntro({ ...base, seenOnProfile: [opened!] }, ID)).toBe(false);
  });
  it("not when another overlay is up", () => {
    expect(shouldShowFeatureIntro({ ...base, overlayUp: true }, ID)).toBe(false);
    expect(shouldShowFeatureIntro({ ...base, overlayUp: true }, INSTAGRAM_ID)).toBe(false);
  });
  it("other intros don't count", () => {
    expect(shouldShowFeatureIntro({ ...base, seenOnProfile: ["other-intro"] }, ID)).toBe(true);
    expect(shouldShowFeatureIntro({ ...base, seenOnProfile: ["other-intro"] }, INSTAGRAM_ID)).toBe(true);
  });

  it("shows only Workout Match when both Home intros are unseen", () => {
    expect(firstFeatureIntroToShow(HOME_INTROS, queueBase, [])).toBe(ID);
  });
  it("shows Instagram next when Workout Match is already seen", () => {
    expect(firstFeatureIntroToShow(HOME_INTROS, { ...queueBase, seenOnProfile: [ID] }, [])).toBe(INSTAGRAM_ID);
  });
  it("shows neither intro once both are seen on the profile or locally", () => {
    expect(firstFeatureIntroToShow(HOME_INTROS, { ...queueBase, seenOnProfile: HOME_INTROS }, [])).toBeNull();
    expect(firstFeatureIntroToShow(HOME_INTROS, queueBase, HOME_INTROS)).toBeNull();
  });
  it("does not replace the first intro with Instagram while another overlay is up", () => {
    expect(firstFeatureIntroToShow(HOME_INTROS, { ...queueBase, overlayUp: true }, [])).toBeNull();
  });
});

import { DISCOVER_INTRO, DISCOVER_INTRO_CUTOFF, HOME_INTROS as REAL_HOME_INTROS, accountPredatesNewDiscover, homeIntrosFor, introVideoAllowed, needsMarkSeen } from "../feature-intro";

describe("new Discover intro", () => {
  const old = "2026-06-01T10:00:00Z";
  const mealsOn = { enabled: true, ready: true };
  const queue = (who: Parameters<typeof homeIntrosFor>[1], seen: string[] = []) =>
    firstFeatureIntroToShow(homeIntrosFor(REAL_HOME_INTROS, who), { ...queueBase, seenOnProfile: seen }, []);

  it("order: Discover, then Workout Match, then Instagram import", () => {
    expect(REAL_HOME_INTROS).toEqual([DISCOVER_INTRO, ID, INSTAGRAM_ID]);
    expect(DISCOVER_INTRO).toBe("new-discover-2026-12");
  });
  it("creation date: before the cutoff shows it, at or after skips to the next, unknown never shows it", () => {
    expect(DISCOVER_INTRO_CUTOFF).toBe("2026-12-26T17:20:00Z");
    expect(accountPredatesNewDiscover("2026-12-26T17:19:59Z")).toBe(true);
    expect(accountPredatesNewDiscover("2026-12-26T17:20:00Z")).toBe(false);
    expect(accountPredatesNewDiscover("2026-12-27T08:00:00Z")).toBe(false);
    expect(accountPredatesNewDiscover(null)).toBe(false);
    expect(accountPredatesNewDiscover(undefined)).toBe(false);
    expect(accountPredatesNewDiscover("not a date")).toBe(false);
    expect(queue({ createdAt: old, meals: mealsOn })).toBe(DISCOVER_INTRO);
    expect(queue({ createdAt: "2026-12-27T08:00:00Z", meals: mealsOn })).toBe(ID);
    expect(queue({ createdAt: null, meals: mealsOn })).toBe(ID);
  });
  it("flag: only members whose Discover shows meals; otherwise the next intro", () => {
    expect(queue({ createdAt: old, meals: { enabled: false, ready: true } })).toBe(ID);
    // Still loading for an account it could apply to: nothing yet, so no later intro jumps ahead.
    expect(queue({ createdAt: old, meals: { enabled: false, ready: false } })).toBeNull();
    // A newer account never waits for the flag.
    expect(queue({ createdAt: "2026-12-27T08:00:00Z", meals: { enabled: false, ready: false } })).toBe(ID);
  });
  it("opening Discover counts as seen, with no request when already marked", () => {
    const opened = INTRO_FOR_PATH["/groups"];
    expect(opened).toBe(DISCOVER_INTRO);
    expect(needsMarkSeen(opened!, [], false)).toBe(true);
    expect(needsMarkSeen(opened!, undefined, false)).toBe(true);
    expect(needsMarkSeen(opened!, [DISCOVER_INTRO], false)).toBe(false);
    expect(needsMarkSeen(opened!, [], true)).toBe(false);
    expect(queue({ createdAt: old, meals: mealsOn }, [opened!])).toBe(ID);
  });
  it("one intro per visit: each visit gets the next unseen one", () => {
    const who = { createdAt: old, meals: mealsOn };
    const first = queue(who);
    expect(first).toBe(DISCOVER_INTRO);
    const second = queue(who, [first!]);
    expect(second).toBe(ID);
    expect(queue(who, [first!, second!])).toBe(INSTAGRAM_ID);
    expect(queue(who, [...REAL_HOME_INTROS])).toBeNull();
  });
  it("video: still only with reduced motion, data saver or 2g", () => {
    expect(introVideoAllowed({ reducedMotion: false })).toBe(true);
    expect(introVideoAllowed({ reducedMotion: false, saveData: false, effectiveType: "4g" })).toBe(true);
    expect(introVideoAllowed({ reducedMotion: true })).toBe(false);
    expect(introVideoAllowed({ reducedMotion: false, saveData: true })).toBe(false);
    expect(introVideoAllowed({ reducedMotion: false, effectiveType: "2g" })).toBe(false);
    expect(introVideoAllowed({ reducedMotion: false, effectiveType: "slow-2g" })).toBe(false);
  });
});
