import { describe, expect, it } from "vitest";
import { DOUBLE_TAP_MS, DOUBLE_TAP_SLOP, doubleTapCheer, nextTap, type Tap } from "@/lib/double-tap";

const tap = (at: number, x = 100, y = 200): Tap => ({ at, x, y });

describe("double-tap detection", () => {
  it("uses a 250ms window", () => expect(DOUBLE_TAP_MS).toBe(250));

  it("a first tap is never a double-tap and is remembered", () => {
    expect(nextTap(null, tap(1000))).toEqual({ double: false, pending: tap(1000) });
  });

  it("a second tap inside the window, at the same spot, is a double-tap", () => {
    expect(nextTap(tap(1000), tap(1180))).toEqual({ double: true, pending: null });
    expect(nextTap(tap(1000), tap(1000 + DOUBLE_TAP_MS)).double).toBe(true);
  });

  it("a second tap after the window is a new single tap", () => {
    expect(nextTap(tap(1000), tap(1251))).toEqual({ double: false, pending: tap(1251) });
  });

  it("two quick taps far apart are not a double-tap", () => {
    expect(nextTap(tap(1000, 40, 200), tap(1100, 40 + DOUBLE_TAP_SLOP + 1, 200)).double).toBe(false);
    expect(nextTap(tap(1000, 40, 200), tap(1100, 40 + DOUBLE_TAP_SLOP, 200)).double).toBe(true);
  });

  it("a third quick tap starts over instead of pairing with the second", () => {
    const first = nextTap(null, tap(1000));
    const second = nextTap(first.pending, tap(1100));
    const third = nextTap(second.pending, tap(1200));
    expect([first.double, second.double, third.double]).toEqual([false, true, false]);
    expect(nextTap(third.pending, tap(1300)).double).toBe(true);
  });
});

describe("double-tap never un-cheers", () => {
  it("not cheered yet: shows the flame and cheers", () => {
    expect(doubleTapCheer(false, true)).toEqual({ flame: true, cheer: true });
  });

  it("already cheered: replays the flame and leaves the cheer alone", () => {
    expect(doubleTapCheer(true, true)).toEqual({ flame: true, cheer: false });
  });

  it("no cheer button: nothing happens", () => {
    expect(doubleTapCheer(false, false)).toEqual({ flame: false, cheer: false });
    expect(doubleTapCheer(true, false)).toEqual({ flame: false, cheer: false });
  });

  it("repeated double-taps cheer exactly once", () => {
    let cheered = false;
    let calls = 0;
    for (let i = 0; i < 4; i++) {
      if (doubleTapCheer(cheered, true).cheer) { cheered = true; calls++; }
    }
    expect(calls).toBe(1);
    expect(cheered).toBe(true);
  });
});
