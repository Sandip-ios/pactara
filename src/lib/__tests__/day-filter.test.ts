import { describe, expect, it } from "vitest";
import pkg from "../../../package.json";
import { FOCUSES } from "@/lib/workout-match";
import {
  CREAM, DAY_LOOKS, FALLBACK_COLOR, WORD_CHIPS, cleanWord, dayWord, lookColor, showSwipeHint, swipeTarget, titleFocus, vividColors,
} from "@/lib/day-filter";
import { clearDayFilterSession, dayFilterSession, saveDayChoice } from "@/lib/day-filter-store";
import { TASKS_VISION_VERSION } from "@/lib/person-segmenter";

describe("the Day word", () => {
  it("is the workout's focus + DAY, uppercase", () => {
    expect(dayWord(["back"])).toBe("BACK DAY");
    expect(dayWord(["chest"])).toBe("CHEST DAY");
    expect(dayWord(["full"])).toBe("FULL BODY DAY");
    expect(dayWord(["push"])).toBe("PUSH DAY");
  });
  it("uses the first focus when there are several", () => {
    expect(dayWord(["glutes", "core"])).toBe("GLUTES DAY");
  });
  it("maps the retired pairs to their first part", () => {
    expect(dayWord(["back_bis"])).toBe("BACK DAY");
    expect(dayWord(["chest_tris"])).toBe("CHEST DAY");
  });
  it("falls back to GYM DAY with no workout", () => {
    expect(dayWord([])).toBe("GYM DAY");
    expect(dayWord(["nonsense"])).toBe("GYM DAY");
  });
  it("offers a chip for all 12 focuses", () => {
    expect(WORD_CHIPS).toHaveLength(12);
    expect(WORD_CHIPS.map((c) => c.key)).toEqual(FOCUSES.map((f) => f.key));
    expect(WORD_CHIPS.find((c) => c.key === "full")?.word).toBe("FULL BODY DAY");
  });
  it("reads the focus from a workout title, first one named wins", () => {
    expect(dayWord(titleFocus("Back & Biceps Builder"))).toBe("BACK DAY");
    expect(dayWord(titleFocus("Chest & Tris Pump"))).toBe("CHEST DAY");
    expect(dayWord(titleFocus("Full Body Burner"))).toBe("FULL BODY DAY");
    expect(dayWord(titleFocus("Glute Builder"))).toBe("GLUTES DAY");
    expect(dayWord(titleFocus("Morning session"))).toBe("GYM DAY");
    expect(dayWord(titleFocus("100 Push-up Challenge"))).toBe("GYM DAY");
    expect(dayWord(titleFocus(null))).toBe("GYM DAY");
  });
  it("keeps a typed word uppercase, at most 18 characters, without adding DAY", () => {
    expect(cleanWord("leg")).toBe("LEG");
    expect(cleanWord("never skip leg day ever")).toBe("NEVER SKIP LEG DAY");
    expect(cleanWord("never skip leg day ever")).toHaveLength(18);
  });
});

describe("the looks", () => {
  it("come in the order None, Solid, Outline, Inset, Stack", () => {
    expect(DAY_LOOKS.map((l) => l.name)).toEqual(["None", "Solid", "Outline", "Inset", "Stack"]);
  });
  it("Inset is cream until the member picks a color", () => {
    expect(lookColor("inset", "#FF0000", false)).toBe(CREAM);
    expect(lookColor("inset", "#FF0000", true)).toBe("#FF0000");
    expect(lookColor("solid", "#FF0000", false)).toBe("#FF0000");
  });
});

describe("swiping", () => {
  const base = { index: 1, count: 5, width: 390, velocity: 0 };
  it("moves on past 30% of the width, else snaps back", () => {
    expect(swipeTarget({ ...base, dx: -120 })).toBe(2);
    expect(swipeTarget({ ...base, dx: -100 })).toBe(1);
    expect(swipeTarget({ ...base, dx: 120 })).toBe(0);
  });
  it("moves on a quick flick", () => {
    expect(swipeTarget({ ...base, dx: -40, velocity: -0.9 })).toBe(2);
    expect(swipeTarget({ ...base, dx: -40, velocity: 0.9 })).toBe(1);
  });
  it("stops at None and at Stack", () => {
    expect(swipeTarget({ ...base, index: 0, dx: 300 })).toBe(0);
    expect(swipeTarget({ ...base, index: 4, dx: -300 })).toBe(4);
  });
  it("shows the hint the first 3 times only", () => {
    expect([0, 1, 2, 3].map(showSwipeHint)).toEqual([true, true, true, false]);
  });
});

describe("clip colors", () => {
  const pixels = (colors: [number, number, number][], each: number) => colors.flatMap((c) => Array.from({ length: each }, () => [...c, 255]).flat());
  it("picks the most vivid bright color first and boosts it", () => {
    const [first, second] = vividColors(pixels([[40, 40, 40], [200, 60, 60], [120, 130, 160], [230, 230, 230]], 200));
    expect(first).toBe("#E60000");
    expect(second).toBe("#7384B8");
  });
  it("falls back on a dull or dark clip", () => {
    expect(vividColors(pixels([[30, 30, 30], [90, 90, 90]], 300))).toEqual([FALLBACK_COLOR, CREAM]);
    expect(vividColors([])).toEqual([FALLBACK_COLOR, CREAM]);
  });
});

describe("going back from the post screen", () => {
  it("keeps the untouched clip and the chosen look", () => {
    clearDayFilterSession();
    const original = new Blob(["a"]);
    const baked = new Blob(["b"]);
    expect(dayFilterSession(original).choice).toBeNull();
    saveDayChoice({ look: "stack", word: "LEGS DAY", color: "#FFFFFF", colorChosen: true }, baked);
    const again = dayFilterSession(baked);
    expect(again.original).toBe(original);
    expect(again.choice?.look).toBe("stack");
    expect(dayFilterSession(new Blob(["c"])).choice).toBeNull();
  });
});

it("loads the cutout files for the installed library version", () => {
  expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(`^${TASKS_VISION_VERSION}`);
});
