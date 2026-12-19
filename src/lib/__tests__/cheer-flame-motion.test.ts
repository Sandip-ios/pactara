import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { afterNextPaint, BIG_FLAME_MS, BIG_FLAME_REST, bigFlameKeyframes, cheerDotKeyframes, cheerPopKeyframes } from "@/lib/cheer-flame-motion";

const all = [...bigFlameKeyframes(false), ...bigFlameKeyframes(true), ...cheerPopKeyframes(), ...cheerDotKeyframes(45)];

describe("cheer flame motion", () => {
  it("animates only transform and opacity", () => {
    for (const frame of all) {
      const animated = Object.keys(frame).filter((k) => k !== "offset" && k !== "easing");
      expect(animated.every((k) => k === "transform" || k === "opacity")).toBe(true);
    }
  });

  it("no cheer flame style uses a CSS filter", () => {
    const css = readFileSync(resolve(__dirname, "../../components/redesign/cheer-flame.css"), "utf8");
    expect(css).not.toMatch(/filter\s*:/);
  });

  it("big flame starts tiny and tilted, never at scale 0", () => {
    const first = bigFlameKeyframes(false)[0];
    expect(first?.transform).toBe(BIG_FLAME_REST);
    expect(BIG_FLAME_REST).toContain("scale(0.01)");
    expect(BIG_FLAME_REST).toContain("rotate(-8deg)");
    expect(first?.opacity).toBe(0);
  });

  it("big flame keeps the approved timing: ~320ms in, ~430ms hold, ~350ms out", () => {
    const frames = bigFlameKeyframes(false);
    const at = (i: number) => Math.round((frames[i]?.offset ?? 0) * BIG_FLAME_MS);
    expect(at(2)).toBeCloseTo(320, -1);
    expect(at(3) - at(2)).toBeCloseTo(430, -1);
    expect(BIG_FLAME_MS - at(3)).toBeCloseTo(350, -1);
    expect(frames[1]?.transform).toContain("scale(1.14)");
    expect(frames[2]?.transform).toContain("rotate(0deg)");
    expect(frames[4]?.transform).toBe("translate3d(0, -40px, 0) scale(1.15) rotate(0deg)");
    expect(frames[4]?.opacity).toBe(0);
  });

  it("reduced motion only fades, without moving", () => {
    const transforms = new Set(bigFlameKeyframes(true).map((f) => f.transform));
    expect(transforms.size).toBe(1);
  });
});

describe("afterNextPaint", () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("waits for the next frame, then runs once", () => {
    vi.useFakeTimers();
    let frame: (() => void) | null = null;
    vi.stubGlobal("requestAnimationFrame", (cb: () => void) => { frame = cb; return 1; });
    const work = vi.fn();
    afterNextPaint(work);
    expect(work).not.toHaveBeenCalled();
    (frame as (() => void) | null)?.();
    expect(work).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(work).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("still runs when no frame ever comes", () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", () => 1);
    const work = vi.fn();
    afterNextPaint(work);
    vi.advanceTimersByTime(200);
    expect(work).toHaveBeenCalledTimes(1);
  });
});
