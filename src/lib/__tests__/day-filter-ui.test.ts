import { describe, expect, it } from "vitest";
import {
  FILTER_INTRO_KEY, FILTER_TRIED_KEY, FILTER_VISITS_KEY, FILTER_WORD_TIP_KEY,
  acknowledgeWordTip, beginFilterVisit, markFilterTip, rowDrag, rowOffset, rowSize, rowTarget, showFilterIntro, showFilterReminder, showWordTip, titleWord,
} from "@/lib/day-filter-ui";

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
}
const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };

describe("the filter row", () => {
  it("puts the selected circle in the middle, its neighbor 72px away and the rest 58px apart", () => {
    expect([-2, -1, 0, 1, 2, 3].map(rowOffset)).toEqual([-130, -72, 0, 72, 130, 188]);
  });
  it("makes the selected circle 76px and the others 48px", () => {
    expect([0, 1, -1, 3].map(rowSize)).toEqual([76, 48, 48, 48]);
    expect(rowSize(0.5)).toBe(62);
  });
  it("follows the finger and stops at the first and last filter", () => {
    expect(rowDrag(1, -64, 5)).toBe(2);
    expect(rowDrag(0, 200, 5)).toBe(0);
    expect(rowDrag(4, -200, 5)).toBe(4);
  });
  it("lands on the nearest filter, one further on a flick", () => {
    expect(rowTarget({ position: 1.4, velocity: 0, count: 5 })).toBe(1);
    expect(rowTarget({ position: 1.6, velocity: 0, count: 5 })).toBe(2);
    expect(rowTarget({ position: 1.2, velocity: -0.9, count: 5 })).toBe(2);
    expect(rowTarget({ position: 1.8, velocity: 0.9, count: 5 })).toBe(1);
    expect(rowTarget({ position: 4, velocity: -2, count: 5 })).toBe(4);
    expect(rowTarget({ position: 0, velocity: 2, count: 5 })).toBe(0);
  });
  it("writes the word in title case for the intro chip", () => {
    expect(titleWord("BACK DAY")).toBe("Back Day");
    expect(titleWord("FULL BODY DAY")).toBe("Full Body Day");
  });
});

describe("the intro sheet shows once", () => {
  it("shows on the first visit and never after it was marked", () => {
    const store = memory();
    expect(showFilterIntro(beginFilterVisit(store))).toBe(true);
    markFilterTip(store, FILTER_INTRO_KEY);
    expect(showFilterIntro(beginFilterVisit(store))).toBe(false);
  });
  it("still works when storage is blocked", () => {
    expect(() => markFilterTip(broken, FILTER_INTRO_KEY)).not.toThrow();
    expect(beginFilterVisit(broken)).toEqual({ introSeen: false, wordTipSeen: false, tried: false, visits: 1 });
    expect(beginFilterVisit(null).visits).toBe(1);
  });
});

describe("the word tip shows once", () => {
  it("waits for a filter to land and for the intro sheet to close", () => {
    expect(showWordTip({ seen: false, look: "none", introOpen: false })).toBe(false);
    expect(showWordTip({ seen: false, look: "solid", introOpen: true })).toBe(false);
    expect(showWordTip({ seen: false, look: "solid", introOpen: false })).toBe(true);
    expect(showWordTip({ seen: false, look: "stack", introOpen: false })).toBe(true);
  });
  it.each(["word", "filter"] as const)("never shows again after a visible tip is acknowledged by %s", (action) => {
    const store = memory();
    expect(acknowledgeWordTip(store, true, action)).toBe(true);
    const tips = beginFilterVisit(store);
    expect(showWordTip({ seen: tips.wordTipSeen, look: "solid", introOpen: false })).toBe(false);
  });
  it.each(["next", "back"] as const)("shows again next visit after %s without acknowledgment", (action) => {
    const store = memory();
    expect(showWordTip({ seen: beginFilterVisit(store).wordTipSeen, look: "solid", introOpen: false })).toBe(true);
    expect(store.data.has(FILTER_WORD_TIP_KEY)).toBe(false);
    expect(acknowledgeWordTip(store, true, action)).toBe(false);
    expect(showWordTip({ seen: beginFilterVisit(store).wordTipSeen, look: "outline", introOpen: false })).toBe(true);
  });
  it.each(["word", "filter"] as const)("does not mark a hidden tip when interacting with %s", (action) => {
    const store = memory();
    expect(acknowledgeWordTip(store, false, action)).toBe(false);
    expect(store.data.has(FILTER_WORD_TIP_KEY)).toBe(false);
  });
  it("acknowledges for the visit even when storage is blocked", () => {
    expect(acknowledgeWordTip(broken, true, "word")).toBe(true);
  });
});

describe("the reminder", () => {
  const base = { introSeen: true, introOpen: false, tried: false, visits: 1, look: "none" as const };
  it("shows on None after the intro was closed", () => {
    expect(showFilterReminder(base)).toBe(true);
    expect(showFilterReminder({ ...base, introSeen: false })).toBe(false);
    expect(showFilterReminder({ ...base, introOpen: true })).toBe(false);
    expect(showFilterReminder({ ...base, look: "solid" })).toBe(false);
  });
  it("shows on the first 3 visits only", () => {
    const store = memory({ [FILTER_INTRO_KEY]: "1" });
    const shown = [1, 2, 3, 4].map(() => showFilterReminder({ ...base, ...beginFilterVisit(store) }));
    expect(shown).toEqual([true, true, true, false]);
  });
  it("stops for good once a filter was tried, and stops counting visits", () => {
    const store = memory({ [FILTER_INTRO_KEY]: "1" });
    beginFilterVisit(store);
    markFilterTip(store, FILTER_TRIED_KEY);
    const tips = beginFilterVisit(store);
    expect(tips).toMatchObject({ tried: true, visits: 1 });
    expect(store.data.get(FILTER_VISITS_KEY)).toBe("1");
    expect(showFilterReminder({ ...base, ...tips })).toBe(false);
  });
});
