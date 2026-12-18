import { describe, expect, it } from "vitest";
import { nextHideOnScroll, SHOWN_AT_TOP, type HideOnScrollState } from "../use-hide-on-scroll";

const MAX = 2000;
const run = (ys: number[], start: HideOnScrollState = SHOWN_AT_TOP, max = MAX) =>
  ys.reduce((state, y) => nextHideOnScroll(state, { y, max }), start);

describe("nextHideOnScroll", () => {
  it("hides after scrolling down more than 8px", () => {
    const shown: HideOnScrollState = { hidden: false, anchor: 100 };
    expect(run([108], shown).hidden).toBe(false);
    expect(run([109], shown).hidden).toBe(true);
  });

  it("adds up small steps down in the same direction", () => {
    expect(run([103, 106, 109], { hidden: false, anchor: 100 }).hidden).toBe(true);
  });

  it("comes back after scrolling up more than 4px", () => {
    const hidden: HideOnScrollState = { hidden: true, anchor: 500 };
    expect(run([496], hidden).hidden).toBe(true);
    expect(run([495], hidden).hidden).toBe(false);
  });

  it("measures the way back up from the lowest point reached", () => {
    expect(run([600, 700, 697], { hidden: true, anchor: 500 }).hidden).toBe(true);
    expect(run([600, 700, 695], { hidden: true, anchor: 500 }).hidden).toBe(false);
  });

  it("measures the way down from the highest point reached", () => {
    // Up to 300, then 6px down: not enough. 9px down from 300: hides.
    expect(run([300, 306], { hidden: false, anchor: 400 }).hidden).toBe(false);
    expect(run([300, 309], { hidden: false, anchor: 400 }).hidden).toBe(true);
  });

  it("always shows near the top", () => {
    expect(run([39], { hidden: true, anchor: 39 }).hidden).toBe(false);
    expect(run([0, 39]).hidden).toBe(false);
    expect(run([0, 60]).hidden).toBe(true);
  });

  it("always shows when the page cannot scroll", () => {
    expect(nextHideOnScroll({ hidden: true, anchor: 300 }, { y: 300, max: 0 }).hidden).toBe(false);
    expect(run([100, 200], SHOWN_AT_TOP, 0).hidden).toBe(false);
  });

  it("always shows while a sheet or the keyboard is open", () => {
    expect(nextHideOnScroll({ hidden: true, anchor: 300 }, { y: 400, max: MAX, forceShow: true }).hidden).toBe(false);
  });

  it("ignores the bounce past the end of the page", () => {
    // Overscroll to 2040 and spring back to 2000 is not a scroll up.
    expect(run([2000, 2040, 2000], { hidden: true, anchor: 1900 }).hidden).toBe(true);
  });
});
