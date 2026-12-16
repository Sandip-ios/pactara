import { afterEach, describe, expect, it, vi } from "vitest";
import pkg from "../../../package.json";
import { FOCUSES } from "@/lib/workout-match";
import {
  CREAM, DAY_LOOKS, FALLBACK_COLOR, FIXED_COLORS, FRONT_DIM, WORD_CHIPS, WORD_GRID, cleanWord, createDayRenderer, cutoutNote, dayWord, glyphBox, lookColor, swipeTarget, titleFocus,
  visibleView, vividColors, wordColors, wordLayer, wordWidth,
} from "@/lib/day-filter";
import { clearDayFilterSession, dayFilterSession, saveDayChoice } from "@/lib/day-filter-store";
import { BAND_LIMIT, FRAME_LIMIT, HOLD_FRAMES, TASKS_VISION_VERSION, WORD_LIMIT, alphaGrid, bandCoverage, wordHidden, createCutoutHold, cutoutDelegates, cutoutUsable, judgeCutout, type CutoutMask } from "@/lib/person-segmenter";

describe("the Day word", () => {
  it("is the workout's focus + DAY, uppercase", () => {
    expect(dayWord(["back"])).toBe("BACK DAY");
    expect(dayWord(["chest"])).toBe("CHEST DAY");
    expect(dayWord(["full"])).toBe("FULL BODY DAY");
    expect(dayWord(["push"])).toBe("PUSH DAY");
  });
  it("uses the first focus when there are several", () => {
    expect(dayWord(["glutes", "core"])).toBe("GLUTES DAY");
  });
  it("maps the retired pairs to their first part", () => {
    expect(dayWord(["back_bis"])).toBe("BACK DAY");
    expect(dayWord(["chest_tris"])).toBe("CHEST DAY");
  });
  it("falls back to GYM DAY with no workout", () => {
    expect(dayWord([])).toBe("GYM DAY");
    expect(dayWord(["nonsense"])).toBe("GYM DAY");
  });
  it("offers a chip for all 12 focuses", () => {
    expect(WORD_CHIPS).toHaveLength(12);
    expect(WORD_CHIPS.map((c) => c.key)).toEqual(FOCUSES.map((f) => f.key));
    expect(WORD_CHIPS.find((c) => c.key === "full")?.word).toBe("FULL BODY DAY");
  });
  it("reads the focus from a workout title, first one named wins", () => {
    expect(dayWord(titleFocus("Back & Biceps Builder"))).toBe("BACK DAY");
    expect(dayWord(titleFocus("Chest & Tris Pump"))).toBe("CHEST DAY");
    expect(dayWord(titleFocus("Full Body Burner"))).toBe("FULL BODY DAY");
    expect(dayWord(titleFocus("Glute Builder"))).toBe("GLUTES DAY");
    expect(dayWord(titleFocus("Morning session"))).toBe("GYM DAY");
    expect(dayWord(titleFocus("100 Push-up Challenge"))).toBe("GYM DAY");
    expect(dayWord(titleFocus(null))).toBe("GYM DAY");
  });
  it("keeps a typed word uppercase, at most 18 characters, without adding DAY", () => {
    expect(cleanWord("leg")).toBe("LEG");
    expect(cleanWord("never skip leg day ever")).toBe("NEVER SKIP LEG DAY");
    expect(cleanWord("never skip leg day ever")).toHaveLength(18);
  });
});

describe("the looks", () => {
  it("come in the order None, Solid, Outline, Inset, Stack", () => {
    expect(DAY_LOOKS.map((l) => l.name)).toEqual(["None", "Solid", "Outline", "Inset", "Stack"]);
  });
  it("Inset is cream until the member picks a color", () => {
    expect(lookColor("inset", "#FF0000", false)).toBe(CREAM);
    expect(lookColor("inset", "#FF0000", true)).toBe("#FF0000");
    expect(lookColor("solid", "#FF0000", false)).toBe("#FF0000");
  });
});

describe("swiping", () => {
  const base = { index: 1, count: 5, width: 390, velocity: 0 };
  it("moves on past 30% of the width, else snaps back", () => {
    expect(swipeTarget({ ...base, dx: -120 })).toBe(2);
    expect(swipeTarget({ ...base, dx: -100 })).toBe(1);
    expect(swipeTarget({ ...base, dx: 120 })).toBe(0);
  });
  it("moves on a quick flick", () => {
    expect(swipeTarget({ ...base, dx: -40, velocity: -0.9 })).toBe(2);
    expect(swipeTarget({ ...base, dx: -40, velocity: 0.9 })).toBe(1);
  });
  it("stops at None and at Stack", () => {
    expect(swipeTarget({ ...base, index: 0, dx: 300 })).toBe(0);
    expect(swipeTarget({ ...base, index: 4, dx: -300 })).toBe(4);
  });
});

describe("clip colors", () => {
  it("offers the two sampled colors followed by the six named word colors", () => {
    expect(wordColors(["#123456", "#654321"])).toEqual([
      { color: "#123456", label: "Color 1 from your clip" },
      { color: "#654321", label: "Color 2 from your clip" },
      { color: "#EADABD", label: "Cream" },
      { color: "#A3241C", label: "Red" },
      { color: "#2C4F8F", label: "Navy blue" },
      { color: "#8F9360", label: "Olive green" },
      { color: "#FFFFFF", label: "White" },
      { color: "#7C3AED", label: "Purple" },
    ]);
  });
  const pixels = (colors: [number, number, number][], each: number) => colors.flatMap((c) => Array.from({ length: each }, () => [...c, 255]).flat());
  it("removes the cream-like fallback without changing the fixed colors", () => {
    expect(wordColors([FALLBACK_COLOR, "#E2D6BA"])).toEqual([
      { color: FALLBACK_COLOR, label: "Color 1 from your clip" }, ...FIXED_COLORS,
    ]);
  });
  it.each(FIXED_COLORS)("always keeps $label and removes exact or near sampled copies", ({ color }) => {
    const near = `#${(Number.parseInt(color.slice(1, 3), 16) === 255 ? 254 : Number.parseInt(color.slice(1, 3), 16) + 1).toString(16).padStart(2, "0")}${color.slice(3)}`;
    expect(wordColors([color.toLowerCase(), near])).toEqual(FIXED_COLORS);
  });
  it("keeps only the first of near-identical sampled colors", () => {
    expect(wordColors(["#123456", "#133557"])).toEqual([
      { color: "#123456", label: "Color 1 from your clip" }, ...FIXED_COLORS,
    ]);
  });
  it("uses Euclidean distance strictly below 40", () => {
    expect(wordColors(["#000000", "#270000"])).toHaveLength(7);
    expect(wordColors(["#000000", "#280000"])).toHaveLength(8);
    expect(wordColors(["#000000", "#202020"])).toHaveLength(8);
  });
  it("does not select a merely similar remaining dot for a removed color", () => {
    const chosen = "#E2D6BA";
    const colors = wordColors([chosen, "#EADABD"]);
    expect(colors.some(({ color }) => color.toUpperCase() === chosen.toUpperCase())).toBe(false);
    expect(colors.filter(({ color }) => color.toUpperCase() === "#eadabd".toUpperCase())).toEqual([FIXED_COLORS[0]]);
  });
  it("picks the most vivid bright color first and boosts it", () => {
    const [first, second] = vividColors(pixels([[40, 40, 40], [200, 60, 60], [120, 130, 160], [230, 230, 230]], 200));
    expect(first).toBe("#E60000");
    expect(second).toBe("#7384B8");
  });
  it("falls back on a dull or dark clip", () => {
    expect(vividColors(pixels([[30, 30, 30], [90, 90, 90]], 300))).toEqual([FALLBACK_COLOR, CREAM]);
    expect(vividColors([])).toEqual([FALLBACK_COLOR, CREAM]);
  });
});

describe("going back from the post screen", () => {
  it("keeps the untouched clip and the chosen look", () => {
    clearDayFilterSession();
    const original = new Blob(["a"]);
    const baked = new Blob(["b"]);
    expect(dayFilterSession(original).choice).toBeNull();
    saveDayChoice({ look: "stack", word: "LEGS DAY", color: "#FFFFFF", colorChosen: true }, baked);
    const again = dayFilterSession(baked);
    expect(again.original).toBe(original);
    expect(again.choice?.look).toBe("stack");
    expect(dayFilterSession(new Blob(["c"])).choice).toBeNull();
  });
});

it("loads the cutout files for the installed library version", () => {
  expect(pkg.dependencies["@mediapipe/tasks-vision"]).toBe(`^${TASKS_VISION_VERSION}`);
});

// ---------- Drawing on a phone ----------

type Rect = { x: number; y: number; w: number; h: number };
type Metrics = { width: number; actualBoundingBoxLeft?: number; actualBoundingBoxRight?: number; actualBoundingBoxAscent?: number; actualBoundingBoxDescent?: number };

/**
 * A stand-in canvas that only tracks where ink lands: text is a box as wide as its advance, drawing a
 * canvas copies its ink, and reading pixels reports alpha inside the ink that is on the canvas.
 */
function fakeCanvases(measure: (text: string, fontPx: number, family: string) => Metrics, opts: { blankFor?: (family: string) => boolean } = {}) {
  const made: FakeCanvas[] = [];
  class FakeCanvas {
    width = 300;
    height = 150;
    ink: Rect[] = [];
    private ctx: Record<string, unknown> | null = null;
    getContext() {
      if (this.ctx) return this.ctx;
      const self = this;
      let tx = 0, ty = 0, sy = 1, font = "10px sans-serif", align = "start";
      const px = () => Number(/(\d+(\.\d+)?)px/.exec(font)?.[1] ?? 10);
      const family = () => font.replace(/^.*px\s*/, "");
      const state: Record<string, unknown> = {
        get font() { return font; }, set font(v: string) { font = v; },
        get textAlign() { return align; }, set textAlign(v: string) { align = v; },
        measureText: (text: string) => measure(text, px(), family()),
        translate: (x: number, y: number) => { tx += x; ty += y * sy; },
        scale: (_x: number, y: number) => { sy *= y; },
        setTransform: () => { tx = 0; ty = 0; sy = 1; },
        clearRect: () => { self.ink = []; },
        fill: () => undefined,
        fillRect: () => undefined,
        clip: () => undefined,
        fillText: (text: string, x: number, y: number) => {
          if (opts.blankFor?.(family())) return;
          const m = measure(text, px(), family());
          const left = align === "center" ? x - m.width / 2 : x;
          const up = px() * 0.7;
          self.ink.push({ x: tx + left, y: ty + (y - up) * sy, w: m.width, h: up * sy });
        },
        drawImage: (src: FakeCanvas, dx: number, dy: number, dw?: number, dh?: number) => {
          const kx = dw === undefined ? 1 : dw / src.width;
          const ky = dh === undefined ? 1 : dh / src.height;
          for (const r of src.ink) self.ink.push({ x: tx + dx + r.x * kx, y: ty + dy + r.y * ky, w: r.w * kx, h: r.h * ky });
        },
        getImageData: (_x: number, _y: number, w: number, h: number) => {
          const data = new Uint8ClampedArray(w * h * 4);
          if (self.inside().length) data.fill(255);
          return { data, width: w, height: h };
        },
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
        createPattern: () => null,
      };
      this.ctx = new Proxy(state, { get: (t, k: string) => (k in t ? t[k] : () => undefined), set: (t, k: string, v) => { t[k] = v; return true; } });
      return this.ctx;
    }
    /** Ink rectangles clipped to the canvas, with a real size. */
    inside(): Rect[] {
      return this.ink.map((r) => {
        const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y);
        const x1 = Math.min(this.width, r.x + r.w), y1 = Math.min(this.height, r.y + r.h);
        return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }).filter((r) => r.w > 1 && r.h > 1 && Number.isFinite(r.w) && Number.isFinite(r.h));
    }
  }
  vi.stubGlobal("document", { createElement: () => { const c = new FakeCanvas(); made.push(c); return c; } });
  return made;
}

describe("the word layer on a phone", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const advance = (text: string, fontPx: number) => text.length * fontPx * 0.4;
  const inkOf = (layer: unknown) => (layer as { inside: () => Rect[] }).inside();

  it.each([
    ["zero", { actualBoundingBoxLeft: 0, actualBoundingBoxRight: 0, actualBoundingBoxAscent: 0, actualBoundingBoxDescent: 0 }],
    ["negative", { actualBoundingBoxLeft: -40, actualBoundingBoxRight: -40, actualBoundingBoxAscent: -5, actualBoundingBoxDescent: -5 }],
    ["missing", {}],
    ["not a number", { actualBoundingBoxLeft: Number.NaN, actualBoundingBoxRight: Number.NaN, actualBoundingBoxAscent: Number.NaN, actualBoundingBoxDescent: Number.NaN }],
  ])("is not blank when measureText reports %s bounding boxes", (_name, boxes) => {
    fakeCanvases((text, px) => ({ width: advance(text, px), ...boxes }));
    for (const look of ["solid", "outline", "inset", "stack"] as const) {
      const { layer, blank } = wordLayer(look, "GYM DAY", "#E8B888", 540, 960);
      expect(blank).toBe(false);
      const ink = inkOf(layer);
      expect(ink.length).toBeGreaterThan(0);
      // The whole word is on the frame, centered, about 77% of its width.
      const left = Math.min(...ink.map((r) => r.x));
      const right = Math.max(...ink.map((r) => r.x + r.w));
      expect(left).toBeGreaterThan(0);
      expect(right).toBeLessThan(540);
      expect((left + right) / 2).toBeCloseTo(270, 0);
      // The outline adds its stroke on each side.
      expect(right - left).toBeGreaterThanOrEqual(540 * 0.77 - 1);
      expect(right - left).toBeLessThanOrEqual(540 * 0.77 + 12);
    }
  });

  it("keeps the whole word on screen when a tall phone crops a 3:4 clip", () => {
    fakeCanvases((text, px) => ({ width: advance(text, px) }));
    const view = visibleView(720, 960, 390, 844);
    for (const look of ["solid", "outline", "inset", "stack"] as const) {
      const ink = inkOf(wordLayer(look, "FULL BODY DAY", "#E8B888", 720, 960, view).layer);
      expect(Math.min(...ink.map((r) => r.x))).toBeGreaterThan(view.left * 720);
      expect(Math.max(...ink.map((r) => r.x + r.w))).toBeLessThan(view.right * 720);
    }
    // A clip the screen shows almost whole keeps its 77% word.
    expect(wordWidth(540, visibleView(540, 960, 390, 693))).toBeCloseTo(540 * 0.77, 5);
  });

  it("still draws a word when even the advance width is zero", () => {
    fakeCanvases(() => ({ width: 0 }), {});
    const box = glyphBox({ width: 0 }, 7, 416, 6);
    expect(box.canvasWidth).toBeGreaterThan(416);
    expect(box.canvasHeight).toBeGreaterThan(20);
    expect(Number.isFinite(box.size) && box.size > 10).toBe(true);
  });

  it("draws the word again with the system face when the styled word comes out empty", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    fakeCanvases((text, px) => ({ width: advance(text, px) }), { blankFor: (family) => family.includes("Bebas") });
    const { layer, blank } = wordLayer("solid", "LEGS DAY", "#FFFFFF", 540, 960);
    expect(blank).toBe(false);
    expect(inkOf(layer).length).toBeGreaterThan(0);
  });

  it("reports a layer that stayed empty, so it is never kept", () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    fakeCanvases((text, px) => ({ width: advance(text, px) }), { blankFor: () => true });
    expect(wordLayer("solid", "LEGS DAY", "#FFFFFF", 540, 960).blank).toBe(true);
  });

  it("keeps the text inside its own canvas with room to spare", () => {
    const box = glyphBox({ width: 524, actualBoundingBoxAscent: 0, actualBoundingBoxDescent: 0 }, 7, 416, 6);
    expect(box.cx).toBeCloseTo(box.canvasWidth / 2, 0);
    expect(box.margin).toBeGreaterThanOrEqual(6 + box.size * 0.1);
    expect(box.margin + box.ascent * box.stretch).toBeLessThan(box.canvasHeight);
  });
});

describe("Inset without the small clip frame", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it.each([false, true])("does not draw a small clip or white border, cutout ready: %s", (cutoutReady) => {
    fakeCanvases((text, px) => ({ width: text.length * px * 0.4 }));
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d")!;
    const source = document.createElement("canvas");
    const drawImage = vi.spyOn(g, "drawImage");
    const fill = vi.spyOn(g, "fill");
    const clip = vi.spyOn(g, "clip");
    createDayRenderer().draw(g, 540, 960, {
      source, look: "inset", word: "GYM DAY", color: CREAM,
      mask: cutoutReady ? { canvas: document.createElement("canvas") as HTMLCanvasElement, coverage: 0.4, stamp: 1, coverageIn: () => 0.4, grid: (n: number) => new Uint8Array(n * n) } : null,
      cutoutFailed: false, view: visibleView(540, 960, 390, 844),
    });
    const sourceDraws = drawImage.mock.calls.filter((args) => args[0] === source);
    expect(sourceDraws).toEqual(cutoutReady ? [] : [[source, 0, 0, 540, 960]]);
    expect(fill).not.toHaveBeenCalled();
    expect(clip).not.toHaveBeenCalled();
    expect(drawImage).toHaveBeenCalled();
  });
});

describe("the person cutout", () => {
  it("starts on the processor engine on iPhone and iPad, the graphics one elsewhere", () => {
    expect(cutoutDelegates("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15", "iPhone", 5)).toEqual(["CPU", "GPU"]);
    expect(cutoutDelegates("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", "MacIntel", 5)).toEqual(["CPU", "GPU"]);
    expect(cutoutDelegates("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", "MacIntel", 0)).toEqual(["GPU", "CPU"]);
    expect(cutoutDelegates("Mozilla/5.0 (Linux; Android 14) Chrome/130", "Linux armv8l", 5)).toEqual(["GPU", "CPU"]);
  });
  it("does not use a mask that marks everything or nothing as the person", () => {
    expect(cutoutUsable(1)).toBe(false);
    expect(cutoutUsable(0.99)).toBe(false);
    expect(cutoutUsable(0)).toBe(false);
    expect(cutoutUsable(Number.NaN)).toBe(false);
    expect(cutoutUsable(0.35)).toBe(true);
  });
  it("refuses a close-up that fills more than 85% of the frame", () => {
    expect(FRAME_LIMIT).toBe(0.85);
    expect(cutoutUsable(0.85)).toBe(true);
    expect(cutoutUsable(0.86)).toBe(false);
    expect(cutoutUsable(0.93)).toBe(false);
    expect(judgeCutout(0.93, 0.5)).toEqual({ usable: false, reason: "frame" });
  });
  it("refuses a cutout that covers more than 90% of the word's own area, whatever the total is", () => {
    expect(BAND_LIMIT).toBe(0.9);
    expect(judgeCutout(0.6, 0.95)).toEqual({ usable: false, reason: "band" });
    expect(judgeCutout(0.6, 1)).toEqual({ usable: false, reason: "band" });
    expect(judgeCutout(0.6, Number.NaN)).toEqual({ usable: false, reason: "band" });
    expect(judgeCutout(0.6, 0.9)).toEqual({ usable: true, reason: "ok" });
    expect(judgeCutout(0.6, 0.3)).toEqual({ usable: true, reason: "ok" });
    expect(judgeCutout(0.6, null)).toEqual({ usable: true, reason: "ok" });
    expect(judgeCutout(0.001, 0)).toEqual({ usable: false, reason: "nobody" });
    expect(judgeCutout(Number.NaN, 0.2)).toEqual({ usable: false, reason: "unreadable" });
  });
  it("measures the person only inside the word's area", () => {
    // 10 x 10 mask: the person fills the top half, so 50% of the frame.
    const alpha = new Uint8ClampedArray(10 * 10 * 4);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 10; x++) alpha[(y * 10 + x) * 4 + 3] = 255;
    expect(bandCoverage(alpha, 10, 10, { left: 0, right: 1, top: 0, bottom: 1 })).toBe(0.5);
    expect(bandCoverage(alpha, 10, 10, { left: 0.1, right: 0.9, top: 0.1, bottom: 0.4 })).toBe(1);
    expect(bandCoverage(alpha, 10, 10, { left: 0.1, right: 0.9, top: 0.6, bottom: 0.9 })).toBe(0);
    expect(bandCoverage(alpha, 10, 10, { left: 0, right: 1, top: 0.4, bottom: 0.6 })).toBe(0.5);
    // A band outside the frame is clamped, never an error.
    expect(bandCoverage(alpha, 10, 10, { left: -1, right: 2, top: -1, bottom: 2 })).toBe(0.5);
  });
  it("puts the word in front when the person would cover more than 35% of the word's own pixels", () => {
    expect(WORD_LIMIT).toBe(0.35);
    expect(judgeCutout(0.6, 0.5, 0.35)).toEqual({ usable: true, reason: "ok" });
    expect(judgeCutout(0.6, 0.5, 0.36)).toEqual({ usable: false, reason: "word" });
    expect(judgeCutout(0.3, 0.2, 0.8)).toEqual({ usable: false, reason: "word" });
    // A share that cannot be measured never hides the word on a guess.
    expect(judgeCutout(0.6, 0.5, Number.NaN)).toEqual({ usable: false, reason: "word" });
    // No word, nothing to hide.
    expect(judgeCutout(0.6, null, null)).toEqual({ usable: true, reason: "ok" });
    // A frame that is all person is still reported as that.
    expect(judgeCutout(0.93, 0.99, 0.99)).toEqual({ usable: false, reason: "frame" });
  });
  it("measures the word's own pixels, not the box around them", () => {
    const n = 10;
    // The word: two thin letters on row 2, at columns 1 and 8.
    const word = new Uint8Array(n * n);
    word[2 * n + 1] = 255;
    word[2 * n + 8] = 255;
    // The person fills the middle of the frame (columns 2..7): most of the word's box, none of its pixels.
    const middle = new Uint8Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 2; x <= 7; x++) middle[y * n + x] = 255;
    expect(wordHidden(word, middle, n)).toBe(0);
    // The person on the left covers one of the two letters.
    const left = new Uint8Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x <= 4; x++) left[y * n + x] = 255;
    expect(wordHidden(word, left, n)).toBe(0.5);
    // A soft, half-sure mask over everything (a dim clip) counts half: enough to wash the word out.
    expect(wordHidden(word, new Uint8Array(n * n).fill(128), n)).toBeCloseTo(0.5, 2);
    expect(wordHidden(word, new Uint8Array(n * n).fill(255), n)).toBe(1);
    expect(Number.isNaN(wordHidden(new Uint8Array(n * n), left, n))).toBe(true);
  });
  it("judges a repeated word (Stack) by its clearest row", () => {
    const n = 8;
    const word = new Uint8Array(n * n).fill(255);
    // The person covers the bottom three quarters: the top rows of the word stay free.
    const person = new Uint8Array(n * n);
    for (let i = 2 * n; i < n * n; i++) person[i] = 255;
    expect(wordHidden(word, person, n)).toBe(0.75);
    expect(wordHidden(word, person, n, 4)).toBe(0);
    // Covered everywhere, no row is clear.
    expect(wordHidden(word, new Uint8Array(n * n).fill(255), n, 4)).toBe(1);
  });
  it("samples the cutout down to the word's grid", () => {
    const alpha = new Uint8ClampedArray(4 * 4 * 4);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) alpha[(y * 4 + x) * 4 + 3] = 200;
    expect([...alphaGrid(alpha, 4, 4, 2)]).toEqual([200, 0, 200, 0]);
    expect([...alphaGrid(alpha, 0, 0, 2)]).toEqual([0, 0, 0, 0]);
  });
  it("reuses the last good cutout for a few frames, then puts the word in front", () => {
    const hold = createCutoutHold();
    expect(hold.step(false)).toBe("front");
    expect(hold.step(true)).toBe("mask");
    for (let i = 0; i < HOLD_FRAMES; i++) expect(hold.step(false)).toBe("held");
    expect(hold.step(false)).toBe("front");
    expect(hold.step(true)).toBe("mask");
    expect(hold.step(false)).toBe("held");
  });
});

describe("a Day look never looks like None", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  /** `hidden` is how solid the person is over the whole frame, so also the share of the word's pixels it covers. */
  const found = (coverage: number, band: number, stamp = 1, hidden = 0.2): CutoutMask => ({
    canvas: document.createElement("canvas") as HTMLCanvasElement, coverage, stamp, coverageIn: () => band,
    grid: (n) => new Uint8Array(n * n).fill(Math.round(hidden * 255)),
  });
  /** Draws one frame and says what reached the screen: the dimming, the word, and whether the sharp person was painted on top. */
  function drawn(look: "solid" | "outline" | "inset" | "stack", masks: (CutoutMask | null)[]) {
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d")! as CanvasRenderingContext2D & { fillStyle: string };
    const source = document.createElement("canvas");
    const renderer = createDayRenderer();
    const frames = masks.map((mask) => {
      const drawImage = vi.spyOn(g, "drawImage");
      const dims: string[] = [];
      const fillRect = vi.spyOn(g, "fillRect").mockImplementation(() => { dims.push(String(g.fillStyle)); });
      renderer.draw(g, 540, 960, { source, look, word: "GYM DAY", color: CREAM, mask, cutoutFailed: false, view: visibleView(540, 960, 390, 844) });
      const layers = drawImage.mock.calls.map((args) => args[0] as unknown as { ink: unknown[]; width: number });
      const out = {
        // The word layer is frame-sized and carries ink.
        word: layers.some((c) => c !== (source as unknown) && c.width === 540 && c.ink.length > 0),
        dimmed: fillRect.mock.calls.length > 0,
        dim: dims[0] ?? null,
        // Without a cutout the clip itself is drawn straight to the screen, with the word over it.
        front: layers.some((c) => c === (source as unknown)),
        debug: renderer.debug(look),
      };
      drawImage.mockRestore();
      fillRect.mockRestore();
      return out;
    });
    return frames;
  }

  it.each(["solid", "outline", "inset", "stack"] as const)("%s: a cutout marking 93%% of the frame puts the word in front", (look) => {
    fakeCanvases((text, px) => ({ width: text.length * px * 0.4 }));
    const [frame] = drawn(look, [found(0.93, 0.99)]);
    expect(frame).toMatchObject({ word: true, dimmed: true, front: true });
    expect(frame?.debug).toMatchObject({ used: "front", reason: "frame", coverage: 0.93 });
  });

  it("a cutout that covers the word's area puts the word in front even when most of the frame is free", () => {
    fakeCanvases((text, px) => ({ width: text.length * px * 0.4 }));
    const [frame] = drawn("solid", [found(0.5, 0.96)]);
    expect(frame).toMatchObject({ word: true, dimmed: true, front: true });
    expect(frame?.debug).toMatchObject({ used: "front", reason: "band", band: 0.96 });
  });

  it("a good cutout keeps the word behind the person, and is held for a few frames when the next ones are not usable", () => {
    fakeCanvases((text, px) => ({ width: text.length * px * 0.4 }));
    const bad = Array.from({ length: HOLD_FRAMES + 1 }, (_, i) => found(0.95, 1, i + 2));
    const frames = drawn("solid", [found(0.4, 0.3, 1), ...bad]);
    expect(frames[0]).toMatchObject({ word: true, dimmed: true, front: false });
    expect(frames[0]?.debug).toMatchObject({ used: "mask", reason: "ok" });
    for (let i = 1; i <= HOLD_FRAMES; i++) expect(frames[i]?.debug?.used).toBe("held");
    expect(frames[HOLD_FRAMES + 1]).toMatchObject({ word: true, dimmed: true, front: true });
    expect(frames.every((f) => f.word && f.dimmed)).toBe(true);
  });

  it("the same unusable frame drawn again does not use up the hold", () => {
    fakeCanvases((text, px) => ({ width: text.length * px * 0.4 }));
    const good = found(0.4, 0.3, 1);
    const bad = found(0.95, 1, 2);
    const frames = drawn("solid", [good, ...Array.from({ length: 20 }, () => bad)]);
    expect(frames[20]?.debug?.used).toBe("held");
  });

  it.each(["solid", "outline", "inset", "stack"] as const)("%s: a cutout that would hide over 35 percent of the word puts the word in front, even when it passes the frame and area limits", (look) => {
    fakeCanvases((text, px) => ({ width: text.length * px * 0.4 }));
    // The dim close-up: 70% of the frame, 80% of the word's area, 62% of the word's own pixels.
    const [frame] = drawn(look, [found(0.7, 0.8, 1, 0.62)]);
    expect(frame).toMatchObject({ word: true, dimmed: true, front: true });
    expect(frame?.debug).toMatchObject({ used: "front", reason: "word" });
    expect(frame?.debug?.hidden).toBeCloseTo(0.62, 2);
    expect(cutoutNote(frame?.debug ?? null)).toBe("word in front: word would be 62% hidden");
  });

  it("a cutout that leaves the word readable still keeps it behind the person", () => {
    fakeCanvases((text, px) => ({ width: text.length * px * 0.4 }));
    const [frame] = drawn("solid", [found(0.7, 0.8, 1, 0.3)]);
    expect(frame).toMatchObject({ word: true, dimmed: true, front: false });
    expect(cutoutNote(frame?.debug ?? null)).toBe("mask used: yes");
  });

  it("does not hold a last good cutout that would hide the word now", () => {
    fakeCanvases((text, px) => ({ width: text.length * px * 0.4 }));
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d")!;
    const source = document.createElement("canvas");
    const renderer = createDayRenderer();
    const frame = (word: string, mask: CutoutMask) => {
      renderer.draw(g, 540, 960, { source, look: "solid", word, color: CREAM, mask, cutoutFailed: false });
      return renderer.debug("solid");
    };
    const mask = (stamp: number, coverage: number, solid: number): CutoutMask => ({
      canvas: document.createElement("canvas") as HTMLCanvasElement, coverage, stamp, coverageIn: () => 0.3, grid: (n) => new Uint8Array(n * n).fill(solid),
    });
    // A readable frame, then an unusable one: the last good cutout still leaves the word readable, so it is reused.
    expect(frame("GYM DAY", mask(1, 0.4, 40))?.used).toBe("mask");
    expect(frame("GYM DAY", mask(2, 0.95, 255))?.used).toBe("held");
    // With no word yet, a cutout that is solid everywhere is fine to use and becomes the last good one.
    expect(frame("", mask(3, 0.5, 230))?.used).toBe("mask");
    // The word arrives on an unusable frame: the held cutout would cover 90% of it, so it is not reused.
    const hidden = frame("GYM DAY", mask(4, 0.95, 255));
    expect(hidden).toMatchObject({ used: "front", reason: "word" });
    expect(hidden?.hidden).toBeCloseTo(0.9, 2);
    expect(cutoutNote(hidden)).toBe("word in front: word would be 90% hidden");
    expect(WORD_GRID).toBe(96);
  });

  it("always darkens the clip: clearly when the word is in front, more behind the person", () => {
    fakeCanvases((text, px) => ({ width: text.length * px * 0.4 }));
    expect(FRONT_DIM).toBeGreaterThanOrEqual(0.3);
    expect(drawn("solid", [null])[0]?.dim).toBe(`rgba(0,0,0,${FRONT_DIM})`);
    expect(drawn("outline", [found(0.7, 0.8, 1, 0.62)])[0]?.dim).toBe(`rgba(0,0,0,${FRONT_DIM})`);
    expect(drawn("solid", [found(0.4, 0.3)])[0]?.dim).toBe("rgba(0,0,0,0.45)");
  });

  it("no cutout at all still dims the clip and shows the word", () => {
    fakeCanvases((text, px) => ({ width: text.length * px * 0.4 }));
    const [frame] = drawn("stack", [null]);
    expect(frame).toMatchObject({ word: true, dimmed: true, front: true });
    expect(frame?.debug).toMatchObject({ used: "front", reason: "loading" });
  });
});
