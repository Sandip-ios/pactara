import { describe, expect, it } from "vitest";
import {
  beginRecentLoad,
  clearRecentLoads,
  finishRecentLoad,
  initialRecentLoads,
  insertRecentByTapOrder,
  keepLatestRecentLoad,
  latestRecentLoad,
  recentLoadError,
  recentLoadIsCurrent,
  recentLoadingLabel,
  recentPickerCanContinue,
} from "../post-recents-loading";

describe("New post Recents loading", () => {
  it("does nothing when the same loading tile is tapped again", () => {
    const initial = initialRecentLoads();
    const first = beginRecentLoad(initial, { id: "a", kind: "video" }, false);
    const repeated = beginRecentLoad(first.state, { id: "a", kind: "video" }, false);
    expect(repeated.load).toBeNull();
    expect(repeated.state).toBe(first.state);
    expect(first.load).not.toBeNull();
  });

  it("single-select replaces a pending asset and ignores its late completion", () => {
    const first = beginRecentLoad(initialRecentLoads(), { id: "a", kind: "video" }, false);
    const second = beginRecentLoad(first.state, { id: "b", kind: "photo" }, false);
    expect(Object.keys(second.state.pending)).toEqual(["b"]);
    expect(first.load).not.toBeNull();
    expect(recentLoadIsCurrent(second.state, "a", first.load!.run)).toBe(false);
    const stale = finishRecentLoad(second.state, "a", first.load!.run);
    expect(stale.finished).toBe(false);
    expect(stale.state).toBe(second.state);
    expect(finishRecentLoad(second.state, "b", second.load!.run).finished).toBe(true);
  });

  it("multi-select keeps all loads active and adds them in tap order when ready", () => {
    const first = beginRecentLoad(initialRecentLoads(), { id: "a", kind: "video" }, true);
    const second = beginRecentLoad(first.state, { id: "b", kind: "video" }, true);
    const third = beginRecentLoad(second.state, { id: "c", kind: "photo" }, true);
    expect(Object.keys(third.state.pending)).toEqual(["a", "b", "c"]);

    const orders = new Map<string, number>();
    let selected = ["existing"];
    const bMedia = "media-b";
    orders.set(bMedia, second.load!.order);
    selected = insertRecentByTapOrder(selected, bMedia, second.load!.order, orders);
    const afterB = finishRecentLoad(third.state, "b", second.load!.run);
    expect(Object.keys(afterB.state.pending)).toEqual(["a", "c"]);
    expect(selected).toEqual(["existing", "media-b"]);

    const aMedia = "media-a";
    orders.set(aMedia, first.load!.order);
    selected = insertRecentByTapOrder(selected, aMedia, first.load!.order, orders);
    expect(selected).toEqual(["existing", "media-a", "media-b"]);

    const cMedia = "media-c";
    orders.set(cMedia, third.load!.order);
    selected = insertRecentByTapOrder(selected, cMedia, third.load!.order, orders);
    expect(selected).toEqual(["existing", "media-a", "media-b", "media-c"]);
  });

  it("keeps Next disabled until every multi-select load has finished", () => {
    const first = beginRecentLoad(initialRecentLoads(), { id: "a", kind: "video" }, true);
    const second = beginRecentLoad(first.state, { id: "b", kind: "photo" }, true);
    expect(recentPickerCanContinue(1, second.state)).toBe(false);
    const afterA = finishRecentLoad(second.state, "a", first.load!.run).state;
    expect(recentPickerCanContinue(2, afterA)).toBe(false);
    const afterB = finishRecentLoad(afterA, "b", second.load!.run).state;
    expect(recentPickerCanContinue(2, afterB)).toBe(true);
    expect(recentPickerCanContinue(0, afterB)).toBe(false);
  });

  it("switching to single-select keeps only the newest pending tile", () => {
    const first = beginRecentLoad(initialRecentLoads(), { id: "a", kind: "video" }, true);
    const second = beginRecentLoad(first.state, { id: "b", kind: "video" }, true);
    const reduced = keepLatestRecentLoad(second.state);
    expect(Object.keys(reduced.pending)).toEqual(["b"]);
    expect(latestRecentLoad(reduced)?.assetId).toBe("b");
    expect(Object.keys(clearRecentLoads(reduced).pending)).toHaveLength(0);
  });

  it("uses media-specific loading and failure feedback", () => {
    expect(recentLoadingLabel("video")).toBe("Loading video…");
    expect(recentLoadingLabel("photo")).toBe("Loading photo…");
    expect(recentLoadError("video")).toBe(
      "Couldn't load this video. Try again or choose it with Library.",
    );
    expect(recentLoadError("photo")).toBe(
      "Couldn't load this photo. Try again or choose it with Library.",
    );
  });
});
