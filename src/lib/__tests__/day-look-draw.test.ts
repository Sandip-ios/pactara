import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FRONT_DIM, STACK_ROWS, visibleView } from "@/lib/day-filter";
import { DAY_VIDEO_BITS, canvasDraws, drawDayLook, drawReadout, previewScale, recordingBits, wordRuns } from "@/lib/day-look-draw";

const LOOKS = ["solid", "outline", "inset", "stack"] as const;

/** A canvas context that records what is drawn on it, in order. */
function recorder(opts: { failText?: boolean; row?: number[]; noRead?: boolean } = {}) {
  const calls: { op: string; args: unknown[]; fillStyle: unknown; alpha: unknown }[] = [];
  const state: Record<string, unknown> = { fillStyle: "", strokeStyle: "", globalAlpha: 1, font: "" };
  const log = (op: string) => (...args: unknown[]) => { calls.push({ op, args, fillStyle: state["fillStyle"], alpha: state["globalAlpha"] }); };
  const text = (op: string) => (...args: unknown[]) => {
    if (opts.failText) throw new Error("text cannot be drawn");
    log(op)(...args);
  };
  Object.assign(state, {
    drawImage: log("drawImage"), fillRect: log("fillRect"), clearRect: log("clearRect"), save: log("save"), restore: log("restore"),
    translate: log("translate"), scale: log("scale"), setTransform: log("setTransform"),
    fillText: text("fillText"), strokeText: text("strokeText"),
    measureText: (word: string) => ({ width: word.length * 80, actualBoundingBoxAscent: 140, actualBoundingBoxDescent: 0 }),
    getImageData: (_x: number, _y: number, w: number) => {
      if (opts.noRead) throw new Error("pixels cannot be read");
      const data = new Uint8ClampedArray(w * 4);
      (opts.row ?? []).forEach((a, i) => { data[i * 4 + 3] = a; });
      return { data };
    },
  });
  return { g: state as unknown as CanvasRenderingContext2D, calls, ops: () => calls.map((c) => c.op) };
}
const source = {} as CanvasImageSource;

describe("sharper check-in video", () => {
  it("records and bakes the new version at 8 Mbps, classic stays at 2 Mbps", () => {
    expect(recordingBits("new")).toBe(8_000_000);
    expect(DAY_VIDEO_BITS).toBe(8_000_000);
    expect(recordingBits("classic")).toBe(2_000_000);
  });
  it("sizes the preview to the screen's real pixels, never above the clip", () => {
    // A 1440x1920 clip covering a 390x844 screen at 3x needs more pixels than it has: its own size.
    expect(previewScale(1440, 1920, 390, 844, 3)).toBe(1);
    // At 1x the screen has fewer pixels than the clip.
    expect(previewScale(1440, 1920, 390, 844, 1)).toBeCloseTo(844 / 1920, 5);
    expect(previewScale(1080, 1920, 390, 844, 2)).toBeCloseTo((844 / 1920) * 2, 5);
    expect(previewScale(480, 640, 390, 844, 3)).toBe(1);
  });
});

describe("a filter draws the clip, a 30% darkening and the word in front", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it.each(LOOKS)("%s: straight onto the canvas it is given, with no other canvas", (look) => {
    vi.stubGlobal("document", { createElement: () => { throw new Error("no canvas may be created while drawing"); } });
    const { g, calls, ops } = recorder();
    drawDayLook(g, 540, 960, { source, look, word: "LEG DAY", color: "#E8B888" });
    expect(ops()[0]).toBe("drawImage");
    expect(calls[0]?.args).toEqual([source, 0, 0, 540, 960]);
    const dim = calls.find((c) => c.op === "fillRect");
    expect(dim?.fillStyle).toBe(`rgba(0,0,0,${FRONT_DIM})`);
    expect(FRONT_DIM).toBe(0.3);
    expect(dim?.args).toEqual([0, 0, 540, 960]);
    const words = calls.filter((c) => c.op === "fillText" || c.op === "strokeText");
    expect(words.length).toBe(look === "stack" ? STACK_ROWS : 1);
    for (const w of words) expect(w.args[0]).toBe("LEG DAY");
    // The word comes after the darkening, so it sits in front.
    expect(calls.indexOf(words[0]!)).toBeGreaterThan(calls.indexOf(dim!));
    expect(ops().filter((o) => o === "save").length).toBe(ops().filter((o) => o === "restore").length);
  });

  it("None is only the clip", () => {
    const { g, ops } = recorder();
    drawDayLook(g, 540, 960, { source, look: "none", word: "LEG DAY", color: "#E8B888" });
    expect(ops()).toEqual(["drawImage"]);
  });

  it("fills Solid and Inset, outlines Outline, and Stack is one filled row among outlined ones", () => {
    const modes = (look: (typeof LOOKS)[number]) => wordRuns(look, "LEG DAY", 540, 960).map((r) => r.mode);
    expect(modes("solid")).toEqual(["fill"]);
    expect(modes("inset")).toEqual(["fill"]);
    expect(modes("outline")).toEqual(["stroke"]);
    expect(modes("stack")).toEqual(["stroke", "stroke", "fill", "stroke", "stroke", "stroke", "stroke"]);
    expect(wordRuns("none", "LEG DAY", 540, 960)).toEqual([]);
    expect(wordRuns("solid", "   ", 540, 960)).toEqual([]);
  });

  it("keeps the word centered in what a tall phone shows of a 3:4 clip", () => {
    const view = visibleView(720, 960, 390, 844);
    const [run] = wordRuns("solid", "FULL BODY DAY", 720, 960, view, { width: 13 * 80 });
    expect(run?.x).toBeCloseTo(360, 5);
    // 13 letters at 80 per 200px, fitted to 92% of the visible width.
    const visible = (view.right - view.left) * 720;
    expect(((run?.size ?? 0) / 200) * 13 * 80).toBeCloseTo(visible * 0.92, 3);
  });

  it("an error while drawing the word is thrown, not swallowed, and leaves the canvas state balanced", () => {
    const { g, ops } = recorder({ failText: true });
    expect(() => drawDayLook(g, 540, 960, { source, look: "solid", word: "LEG DAY", color: "#FFFFFF" })).toThrow("text cannot be drawn");
    expect(ops().filter((o) => o === "save").length).toBe(ops().filter((o) => o === "restore").length);
  });
});

describe("noticing a canvas that cannot draw", () => {
  it("says no when drawing text throws or leaves no pixels, yes when it does", () => {
    expect(canvasDraws(recorder({ failText: true }).g, 100, 100).ok).toBe(false);
    expect(canvasDraws(recorder({ row: [] }).g, 100, 100).ok).toBe(false);
    expect(canvasDraws(recorder({ row: [0, 0, 255] }).g, 100, 100).ok).toBe(true);
  });
  it("trusts a canvas whose pixels cannot be read back", () => {
    expect(canvasDraws(recorder({ noRead: true }).g, 100, 100).ok).toBeNull();
  });
  it("the hidden readout names the error, the context, the canvas size, the pixel ratio and the font", () => {
    const rows = drawReadout({ contextNull: true, canvasW: 1170, canvasH: 1560, clipW: 1440, clipH: 1920, dpr: 3, mode: "overlay", error: "Error: boom" }, "ready");
    expect(rows).toContain("getContext: null");
    expect(rows).toContain("canvas: 1170 x 1560");
    expect(rows).toContain("devicePixelRatio: 3");
    expect(rows).toContain("font: loaded");
    expect(rows).toContain("draw error: Error: boom");
    expect(rows).toContain("drawing: plain overlay (canvas could not draw)");
  });
});

describe("the cutout is off in the web version", () => {
  it.each(["src/components/redesign/NewCheckInReview.tsx", "src/lib/day-filter-bake.ts", "src/lib/day-look-draw.ts", "src/components/redesign/DayLookOverlay.tsx"])("%s never loads it", (file) => {
    const code = readFileSync(file, "utf8");
    expect(code).not.toMatch(/person-segmenter|mediapipe|createDayRenderer/i);
  });
});
