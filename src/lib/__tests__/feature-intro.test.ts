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
