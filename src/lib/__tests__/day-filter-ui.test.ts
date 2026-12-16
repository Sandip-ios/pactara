import { describe, expect, it } from "vitest";
import {
  FILTER_INTRO_KEY, FILTER_REMINDER_KEY, FILTER_TRIED_KEY, FILTER_WORD_TIP_KEY, INTRO_MIN_MS, RETIRED_FILTER_KEYS,
  acknowledgeWordTip, countReminderShown, createTipStore, introClosed, markFilterTip, readFilterTips, rowDrag, rowOffset, rowSize, rowTarget,
  showFilterIntro, showFilterReminder, showWordTip, titleWord, type TipStore,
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

describe("the intro sheet shows until it is answered", () => {
  it("shows on a phone where every earlier build's key is already set", () => {
    const store = memory(Object.fromEntries(RETIRED_FILTER_KEYS.map((key) => [key, key.endsWith("visits") || key.endsWith("hint") ? "9" : "1"])));
    const tips = readFilterTips(store);
    expect(tips).toEqual({ introSeen: false, wordTipSeen: false, tried: false, reminderShows: 0 });
    expect(showFilterIntro(tips)).toBe(true);
    expect(showWordTip({ seen: tips.wordTipSeen, look: "solid", introOpen: false })).toBe(true);
  });
  it("uses keys no earlier build wrote", () => {
    const current = [FILTER_INTRO_KEY, FILTER_WORD_TIP_KEY, FILTER_TRIED_KEY, FILTER_REMINDER_KEY];
    expect(new Set(current).size).toBe(4);
    for (const key of current) expect(RETIRED_FILTER_KEYS).not.toContain(key);
    expect(RETIRED_FILTER_KEYS).toEqual([
      "pactara:day-filter-hint", "pactara:filters-intro-seen", "pactara:filters-word-tip-seen", "pactara:filters-tried", "pactara:filters-visits",
    ]);
  });
  it("opening the screen any number of times uses nothing up", () => {
    const store = memory();
    for (let i = 0; i < 6; i++) expect(showFilterIntro(readFilterTips(store))).toBe(true);
    expect(store.data.size).toBe(0);
  });
  it("is answered by a button at once, and by closing it only after it was on screen long enough to read", () => {
    expect(introClosed("button", 0)).toBe("seen");
    expect(introClosed("dismiss", INTRO_MIN_MS)).toBe("seen");
    expect(introClosed("dismiss", 5000)).toBe("seen");
    expect(introClosed("dismiss", 0)).toBe("reopen");
    expect(introClosed("dismiss", INTRO_MIN_MS - 1)).toBe("reopen");
  });
  it("never shows again once answered", () => {
    const store = memory();
    markFilterTip(store, FILTER_INTRO_KEY);
    expect(showFilterIntro(readFilterTips(store))).toBe(false);
  });
  it("still works when storage is blocked", () => {
    expect(() => markFilterTip(broken, FILTER_INTRO_KEY)).not.toThrow();
    expect(readFilterTips(broken)).toEqual({ introSeen: false, wordTipSeen: false, tried: false, reminderShows: 0 });
    expect(showFilterIntro(readFilterTips(null))).toBe(true);
  });
});

describe("the seen flags where the phone's storage does not work", () => {
  it.each([
    ["throws", (): TipStore | null => broken],
    ["is missing", (): TipStore | null => null],
    ["cannot even be reached", (): TipStore | null => { throw new Error("no storage"); }],
    ["drops every write", (): TipStore | null => ({ getItem: () => null, setItem: () => undefined })],
  ] as const)("remembers for as long as the app stays open when storage %s", (_name, storage) => {
    const store = createTipStore(storage);
    expect(showFilterIntro(readFilterTips(store))).toBe(true);
    markFilterTip(store, FILTER_INTRO_KEY);
    expect(showFilterIntro(readFilterTips(store))).toBe(false);
    expect(countReminderShown(store)).toBe(1);
    expect(readFilterTips(store).reminderShows).toBe(1);
  });
  it("writes through to working storage and reads what it already holds", () => {
    const real = memory({ [FILTER_TRIED_KEY]: "1" });
    const store = createTipStore(() => real);
    expect(readFilterTips(store).tried).toBe(true);
    markFilterTip(store, FILTER_INTRO_KEY);
    expect(real.data.get(FILTER_INTRO_KEY)).toBe("1");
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
    const tips = readFilterTips(store);
    expect(showWordTip({ seen: tips.wordTipSeen, look: "solid", introOpen: false })).toBe(false);
  });
  it.each(["next", "back"] as const)("shows again next visit after %s without acknowledgment", (action) => {
    const store = memory();
    expect(showWordTip({ seen: readFilterTips(store).wordTipSeen, look: "solid", introOpen: false })).toBe(true);
    expect(store.data.has(FILTER_WORD_TIP_KEY)).toBe(false);
    expect(acknowledgeWordTip(store, true, action)).toBe(false);
    expect(showWordTip({ seen: readFilterTips(store).wordTipSeen, look: "outline", introOpen: false })).toBe(true);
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
  const base = { introSeen: true, introOpen: false, tried: false, reminderShows: 0, look: "none" as const };
  it("shows on None after the intro was answered", () => {
    expect(showFilterReminder(base)).toBe(true);
    expect(showFilterReminder({ ...base, introSeen: false })).toBe(false);
    expect(showFilterReminder({ ...base, introOpen: true })).toBe(false);
    expect(showFilterReminder({ ...base, look: "solid" })).toBe(false);
  });
  it("shows on the first 3 visits it was really on screen", () => {
    const store = memory({ [FILTER_INTRO_KEY]: "1" });
    const shown = [1, 2, 3, 4].map(() => {
      const on = showFilterReminder({ ...base, ...readFilterTips(store) });
      if (on) countReminderShown(store);
      return on;
    });
    expect(shown).toEqual([true, true, true, false]);
  });
  it("a visit where it never showed (the intro was up, the screen reopened) does not use one up", () => {
    const store = memory();
    for (let i = 0; i < 5; i++) expect(showFilterReminder({ ...base, ...readFilterTips(store) })).toBe(false);
    markFilterTip(store, FILTER_INTRO_KEY);
    expect(showFilterReminder({ ...base, ...readFilterTips(store) })).toBe(true);
  });
  it("stops for good once a filter was tried", () => {
    const store = memory({ [FILTER_INTRO_KEY]: "1" });
    markFilterTip(store, FILTER_TRIED_KEY);
    expect(showFilterReminder({ ...base, ...readFilterTips(store) })).toBe(false);
  });
});
