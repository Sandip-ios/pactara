import { describe, expect, it } from "vitest";
import { pullDirection, pullIconState, shouldStartPull, type PullStartInput } from "../pull-to-refresh";

const root = { scrollTop: 0, scrollsY: true, scrollsX: false };
const base: PullStartInput = { refreshing: false, touchCount: 1, insideRoot: true, overlayOpen: false, chain: [root] };

describe("shouldStartPull", () => {
  it("starts when the page's scroll container is at the top", () => {
    expect(shouldStartPull(base)).toBe(true);
  });
  it("does not start once the page is scrolled down", () => {
    expect(shouldStartPull({ ...base, chain: [{ ...root, scrollTop: 40 }] })).toBe(false);
  });
  it("does not start for touches outside the page's container", () => {
    expect(shouldStartPull({ ...base, insideRoot: false })).toBe(false);
  });
  it("does not start while a sheet, dialog or drawer is open", () => {
    expect(shouldStartPull({ ...base, overlayOpen: true })).toBe(false);
  });
  it("does not start inside a horizontal scroller", () => {
    expect(shouldStartPull({ ...base, chain: [{ scrollTop: 0, scrollsY: false, scrollsX: true }, root] })).toBe(false);
  });
  it("does not start when a nested list is scrolled down", () => {
    expect(shouldStartPull({ ...base, chain: [{ scrollTop: 120, scrollsY: true, scrollsX: false }, root] })).toBe(false);
  });
  it("does not start while refreshing or with two fingers", () => {
    expect(shouldStartPull({ ...base, refreshing: true })).toBe(false);
    expect(shouldStartPull({ ...base, touchCount: 2 })).toBe(false);
  });
});

describe("pullDirection", () => {
  it("waits for a small move", () => expect(pullDirection(2, 3)).toBe("pending"));
  it("pulls on a mostly downward move", () => expect(pullDirection(3, 20)).toBe("pull"));
  it("lets a horizontal swipe go", () => expect(pullDirection(25, 10)).toBe("cancel"));
  it("lets an upward move go", () => expect(pullDirection(0, -20)).toBe("cancel"));
});

describe("pullIconState", () => {
  it("follows the finger without reduced motion", () => {
    expect(pullIconState({ still: false, refreshing: false, progress: 0.5 })).toEqual({ rotate: 135, spin: false });
  });
  it("keeps the icon still while pulling with reduced motion", () => {
    expect(pullIconState({ still: true, refreshing: false, progress: 0.5 })).toEqual({ rotate: 0, spin: false });
  });
  it("spins while refreshing even with reduced motion", () => {
    expect(pullIconState({ still: true, refreshing: true, progress: 1 })).toEqual({ rotate: 0, spin: true });
  });
  it("spins while refreshing without reduced motion", () => {
    expect(pullIconState({ still: false, refreshing: true, progress: 1 })).toEqual({ rotate: 0, spin: true });
  });
  it("clamps progress to one full turn", () => {
    expect(pullIconState({ still: false, refreshing: false, progress: 2 })).toEqual({ rotate: 270, spin: false });
    expect(pullIconState({ still: false, refreshing: false, progress: -1 })).toEqual({ rotate: 0, spin: false });
  });
});
