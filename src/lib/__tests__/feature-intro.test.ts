import { describe, expect, it } from "vitest";
import {
  firstFeatureIntroToShow,
  HOME_INTROS,
  homeIntrosFor,
  INTRO_FOR_PATH,
  introVideoAllowed,
  NEW_IN_PACTARA_INTRO,
  newInPactaraButtonBlocked,
  newInPactaraPress,
  WORKOUT_MATCH_INTRO as ID,
  shouldShowFeatureIntro,
} from "../feature-intro";

const base = { version: "new", seenOnProfile: [] as string[], seenLocally: false, overlayUp: false };
const queueBase = { version: "new", seenOnProfile: [] as string[], overlayUp: false };

describe("feature intro", () => {
  it("shows for a new-version member who hasn't seen it", () => {
    expect(shouldShowFeatureIntro(base, ID)).toBe(true);
  });
  it("never shows for classic", () => {
    expect(shouldShowFeatureIntro({ ...base, version: "classic" }, ID)).toBe(false);
  });
  it("not after seen on the profile or locally", () => {
    expect(shouldShowFeatureIntro({ ...base, seenOnProfile: [ID] }, ID)).toBe(false);
    expect(shouldShowFeatureIntro({ ...base, seenLocally: true }, ID)).toBe(false);
  });
  it("not after opening /match (opening marks this intro seen)", () => {
    const opened = INTRO_FOR_PATH["/match"];
    expect(opened).toBe(ID);
    expect(shouldShowFeatureIntro({ ...base, seenOnProfile: [opened!] }, ID)).toBe(false);
  });
  it("not when another overlay is up", () => {
    expect(shouldShowFeatureIntro({ ...base, overlayUp: true }, ID)).toBe(false);
  });
  it("other intros don't count", () => {
    expect(shouldShowFeatureIntro({ ...base, seenOnProfile: ["other-intro"] }, ID)).toBe(true);
  });
});

describe("New in Pactara intro", () => {
  const mealsOn = { enabled: true, ready: true };
  const queue = (meals: { enabled: boolean; ready: boolean }, seen: string[] = [], overlayUp = false) =>
    firstFeatureIntroToShow(homeIntrosFor(HOME_INTROS, meals), { ...queueBase, seenOnProfile: seen, overlayUp }, []);

  it("is the only intro Home opens by itself", () => {
    expect(NEW_IN_PACTARA_INTRO).toBe("new-in-pactara-2026-12");
    expect(HOME_INTROS).toEqual([NEW_IN_PACTARA_INTRO]);
    // Once it is seen nothing else is queued: Workout Match and Instagram import never pop up.
    expect(queue(mealsOn, [NEW_IN_PACTARA_INTRO])).toBeNull();
  });
  it("old and new accounts see it once (no creation date rule)", () => {
    // The rule takes no account date at all: every member with meals gets it, then never again.
    expect(queue(mealsOn)).toBe(NEW_IN_PACTARA_INTRO);
    expect(queue(mealsOn, [NEW_IN_PACTARA_INTRO])).toBeNull();
    expect(firstFeatureIntroToShow(homeIntrosFor(HOME_INTROS, mealsOn), queueBase, [NEW_IN_PACTARA_INTRO])).toBeNull();
  });
  it("members who saw the Workout Match or Instagram import intro still see it once", () => {
    expect(queue(mealsOn, [ID, "instagram-import-2026-12", "new-discover-2026-12"])).toBe(NEW_IN_PACTARA_INTRO);
  });
  it("flag: only members whose Discover shows meals; nothing while it loads", () => {
    expect(queue({ enabled: false, ready: true })).toBeNull();
    expect(queue({ enabled: false, ready: false })).toBeNull();
    expect(queue({ enabled: true, ready: false })).toBeNull();
  });
  it("not before the first-open setup is finished, and never in classic", () => {
    // useFeatureIntroOnHome passes an unfinished first-open flow as overlayUp.
    expect(queue(mealsOn, [], true)).toBeNull();
    expect(firstFeatureIntroToShow(homeIntrosFor(HOME_INTROS, mealsOn), { ...queueBase, version: "classic" }, [])).toBeNull();
    // Seen list not loaded yet: never guess.
    expect(firstFeatureIntroToShow(homeIntrosFor(HOME_INTROS, mealsOn), { ...queueBase, seenOnProfile: undefined }, [])).toBeNull();
  });
  it("opening Discover or the import does not mark it seen", () => {
    expect(INTRO_FOR_PATH["/groups"]).toBeUndefined();
    expect(Object.values(INTRO_FOR_PATH)).not.toContain(NEW_IN_PACTARA_INTRO);
  });
  it("marked seen by Skip, X, Import a reel and Open Discover, not by Next", () => {
    expect(newInPactaraPress(0, "main")).toEqual({ seen: false }); // Next
    expect(newInPactaraPress(0, "second")).toEqual({ seen: true }); // Skip
    expect(newInPactaraPress(0, "close")).toEqual({ seen: true }); // X or swipe down
    expect(newInPactaraPress(1, "close")).toEqual({ seen: true });
    expect(newInPactaraPress(1, "main")).toEqual({ seen: true, then: "import" }); // Import a reel
    expect(newInPactaraPress(1, "second")).toEqual({ seen: true, then: "discover" }); // Open Discover
  });
  it("ignores both bottom buttons for 350 ms after a page change", () => {
    expect(newInPactaraButtonBlocked(null, 1_000)).toBe(false);
    expect(newInPactaraButtonBlocked(1_000, 1_000)).toBe(true);
    expect(newInPactaraButtonBlocked(1_000, 1_349)).toBe(true);
    expect(newInPactaraButtonBlocked(1_000, 1_350)).toBe(false);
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
