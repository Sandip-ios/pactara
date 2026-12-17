import { describe, expect, it } from "vitest";
import { drawCameraFrame, mirrorsRecording, needsCanvasRecording } from "@/lib/camera-mirror";
import { drawDayLook } from "@/lib/day-look-draw";

const LOOKS = ["none", "solid", "outline", "inset", "stack"] as const;
const source = {} as CanvasImageSource;

/** A canvas context that records every call in order and tracks the horizontal flip through save/restore. */
function recorder() {
  const calls: { op: string; args: unknown[]; flipped: boolean }[] = [];
  let flipX = 1;
  const stack: number[] = [];
  const state: Record<string, unknown> = { fillStyle: "", strokeStyle: "", globalAlpha: 1, font: "" };
  const log = (op: string) => (...args: unknown[]) => { calls.push({ op, args, flipped: flipX < 0 }); };
  Object.assign(state, {
    drawImage: log("drawImage"), fillRect: log("fillRect"), fillText: log("fillText"), strokeText: log("strokeText"),
    translate: log("translate"),
    save: () => { stack.push(flipX); },
    restore: () => { flipX = stack.pop() ?? 1; },
    scale: (x: number, y: number) => { flipX *= x; log("scale")(x, y); },
    measureText: (word: string) => ({ width: word.length * 80, actualBoundingBoxAscent: 140, actualBoundingBoxDescent: 0 }),
  });
  return { g: state as unknown as CanvasRenderingContext2D, calls, flipped: () => flipX < 0 };
}

describe("front-camera check-in clips are saved mirrored, like the preview", () => {
  it("mirrors the front camera only", () => {
    expect(mirrorsRecording("user")).toBe(true);
    expect(mirrorsRecording("environment")).toBe(false);
  });

  it("records the front camera through the canvas even with no colour look", () => {
    expect(needsCanvasRecording("user", "none")).toBe(true);
    expect(needsCanvasRecording("user", "")).toBe(true);
    expect(needsCanvasRecording("environment", "none")).toBe(false);
    expect(needsCanvasRecording("environment", "")).toBe(false);
    expect(needsCanvasRecording("environment", "contrast(1.2)")).toBe(true);
  });

  it("draws a front-camera frame flipped left to right, across the whole canvas", () => {
    const { g, calls, flipped } = recorder();
    drawCameraFrame(g, source, 720, 1280, true);
    expect(calls.map((c) => [c.op, c.args])).toEqual([
      ["translate", [720, 0]],
      ["scale", [-1, 1]],
      ["drawImage", [source, 0, 0, 720, 1280]],
    ]);
    expect(calls[2]?.flipped).toBe(true);
    // The flip does not leak into whatever is drawn next.
    expect(flipped()).toBe(false);
  });

  it("draws a back-camera frame as it is", () => {
    const { g, calls } = recorder();
    drawCameraFrame(g, source, 720, 1280, false);
    expect(calls.map((c) => [c.op, c.args])).toEqual([["drawImage", [source, 0, 0, 720, 1280]]]);
    expect(calls[0]?.flipped).toBe(false);
  });

  it.each(LOOKS)("%s: the word drawn after a mirrored frame is never flipped", (look) => {
    const { g, calls } = recorder();
    drawCameraFrame(g, source, 540, 960, true);
    // The review screen and the baked file draw the look over the already-mirrored clip.
    drawDayLook(g, 540, 960, { source, look, word: "LEG DAY", color: "#E8B888" });
    const text = calls.filter((c) => c.op === "fillText" || c.op === "strokeText");
    if (look === "none") expect(text).toHaveLength(0);
    else expect(text.length).toBeGreaterThan(0);
    expect(text.every((c) => !c.flipped)).toBe(true);
    // The look itself never flips the clip a second time.
    const clip = calls.filter((c) => c.op === "drawImage");
    expect(clip.map((c) => c.flipped)).toEqual([true, false]);
  });
});
