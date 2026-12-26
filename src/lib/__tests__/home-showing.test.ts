import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOME_SHOWING_LIMIT_MS, homeTilesIn, isHomeShowing, resetHomeShowingForTest, visiblePhotoStarted, whenHomeShowing } from "@/lib/home-showing";
import { carouselLoadUpTo, isFling, isOnScreen } from "@/lib/near-screen";

beforeEach(() => { vi.useFakeTimers(); resetHomeShowingForTest(); });
afterEach(() => { vi.useRealTimers(); });

describe("Home is showing", () => {
  it("waits for the tiles and the first photo on the screen", () => {
    const run = vi.fn();
    whenHomeShowing(run);
    const arrived = visiblePhotoStarted();
    vi.advanceTimersByTime(3000);
    expect(run).not.toHaveBeenCalled(); // no tiles yet
    homeTilesIn();
    vi.advanceTimersByTime(1000);
    expect(run).not.toHaveBeenCalled(); // photo still loading
    arrived();
    vi.advanceTimersByTime(200);
    expect(run).toHaveBeenCalledTimes(1);
    expect(isHomeShowing()).toBe(true);
  });
  it("with no photo on the screen the tiles are enough", () => {
    const run = vi.fn();
    whenHomeShowing(run);
    homeTilesIn();
    vi.advanceTimersByTime(200);
    expect(run).toHaveBeenCalledTimes(1);
  });
  it("a photo that never arrives stops holding it after the limit", () => {
    const run = vi.fn();
    whenHomeShowing(run);
    visiblePhotoStarted();
    homeTilesIn();
    vi.advanceTimersByTime(HOME_SHOWING_LIMIT_MS - 1);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledTimes(1);
  });
  it("a caller that isn't on Home starts after its own limit, once", () => {
    const run = vi.fn();
    whenHomeShowing(run, { limitMs: 5000 });
    vi.advanceTimersByTime(5000);
    expect(run).toHaveBeenCalledTimes(1);
    homeTilesIn();
    vi.advanceTimersByTime(HOME_SHOWING_LIMIT_MS);
    expect(run).toHaveBeenCalledTimes(1);
  });
  it("runs at once when Home is already showing, and a cancelled caller never runs", () => {
    const cancelled = vi.fn();
    whenHomeShowing(cancelled)();
    homeTilesIn();
    vi.advanceTimersByTime(200);
    expect(cancelled).not.toHaveBeenCalled();
    const late = vi.fn();
    whenHomeShowing(late);
    expect(late).toHaveBeenCalledTimes(1);
  });
});

describe("feed photos near the screen", () => {
  const view = { width: 393, height: 852 };
  it("on the screen means inside the window, sideways too", () => {
    expect(isOnScreen({ top: 600, bottom: 1100, left: 12, right: 381 }, view)).toBe(true);
    expect(isOnScreen({ top: 900, bottom: 1400, left: 12, right: 381 }, view)).toBe(false); // below, only near
    expect(isOnScreen({ top: 600, bottom: 1100, left: 405, right: 774 }, view)).toBe(false); // second carousel photo
  });
  it("a carousel loads its first photo, then the next one, then stays one ahead", () => {
    expect(carouselLoadUpTo(0, false)).toBe(0);
    expect(carouselLoadUpTo(0, true)).toBe(1);
    expect(carouselLoadUpTo(1, true)).toBe(2);
    expect(carouselLoadUpTo(3, false)).toBe(4);
  });
  it("a fling is fast and still going; a normal scroll or a stop is not", () => {
    expect(isFling(8, 16)).toBe(true); // a screen in a tenth of a second
    expect(isFling(1, 16)).toBe(false); // a normal scroll
    expect(isFling(8, 400)).toBe(false); // they stopped
  });
});
