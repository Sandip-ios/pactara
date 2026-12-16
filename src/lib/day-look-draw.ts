/**
 * How the web app draws a Day look for now: the clip, a 30% darkening and the
 * word in front, straight onto the canvas it is given (no cutout, no scratch
 * canvases). The live preview, the round stills and the baked file all call
 * `drawDayLook`; `wordRuns` is the one placement rule, also used by the plain
 * DOM overlay that stands in when a canvas cannot draw.
 */
import {
  FONT_STACK, FRONT_DIM, FULL_VIEW, PROBE, STACK_ROWS, WORD_CENTER, dayFontState, glyphBox, loadDayFont, wordWidth,
  type DayLook, type DayView, type Measured,
} from "@/lib/day-filter";

/** Recording and baking bitrate for the new version's check-in clips. */
export const DAY_VIDEO_BITS = 8_000_000;
const CLASSIC_VIDEO_BITS = 2_000_000;
export const recordingBits = (version: "new" | "classic"): number => (version === "new" ? DAY_VIDEO_BITS : CLASSIC_VIDEO_BITS);

/**
 * How much of the clip's own size the preview canvas needs: the pixels the screen really has
 * (its CSS size x devicePixelRatio, the canvas covering the box), never more than the clip itself.
 */
export function previewScale(clipW: number, clipH: number, boxW: number, boxH: number, dpr: number): number {
  if (!(clipW > 0 && clipH > 0)) return 1;
  if (!(boxW > 0 && boxH > 0)) return Math.min(1, 960 / Math.max(clipW, clipH));
  const cover = Math.max(boxW / clipW, boxH / clipH);
  return Math.min(1, cover * (dpr > 0 ? dpr : 1));
}

/** How much of the word shows through the darkened clip. */
const WORD_ALPHA = 0.92;
const STACK_ALPHA = 0.75;

/** One line of the word: centered on `x`, its capitals starting at `top`, drawn `size` px tall and stretched by `stretch`. */
export type WordRun = {
  x: number; top: number; size: number; stretch: number;
  /** Baseline below `top`, before the stretch. */
  ascent: number;
  mode: "fill" | "stroke"; lineWidth: number; alpha: number;
};

/** Where the word goes for one look. `measured` is the word measured at `PROBE` px. */
export function wordRuns(look: DayLook, word: string, w: number, h: number, view: DayView = FULL_VIEW, measured: Measured = {}): WordRun[] {
  const text = word.trim();
  if (look === "none" || !text || !(w > 0 && h > 0)) return [];
  const width = wordWidth(w, view);
  const x = ((view.left + view.right) / 2) * w;
  if (look === "stack") {
    const row = h / STACK_ROWS;
    const tall = row * 0.78;
    const box = glyphBox(measured, text.length, width, 0, tall);
    const lineWidth = Math.max(1, w * 0.005);
    return Array.from({ length: STACK_ROWS }, (_, i): WordRun => {
      const solid = i === 2;
      return { x, top: row * (i + 0.5) - tall / 2, size: box.size, stretch: box.stretch, ascent: box.ascent, mode: solid ? "fill" : "stroke", lineWidth, alpha: WORD_ALPHA * (solid ? 1 : STACK_ALPHA) };
    });
  }
  const box = glyphBox(measured, text.length, width, 0);
  const tall = box.canvasHeight - box.margin * 2;
  return [{
    x, top: h * WORD_CENTER - tall / 2, size: box.size, stretch: box.stretch, ascent: box.ascent,
    mode: look === "outline" ? "stroke" : "fill", lineWidth: Math.max(1.5, w * 0.008), alpha: WORD_ALPHA,
  }];
}

export type DayLookFrame = {
  source: CanvasImageSource;
  look: DayLook;
  word: string;
  /** Already resolved with `lookColor`. */
  color: string;
  /** What the preview shows of the frame; the baked file gets the same one so the word lands where it was seen. */
  view?: DayView;
};

const measures = new Map<string, Measured>();

/** The word measured at `PROBE` px on the canvas being drawn (kept per word and font state). */
function measureOn(g: CanvasRenderingContext2D, text: string): Measured {
  const key = `${text}|${dayFontState()}`;
  const kept = measures.get(key);
  if (kept) return kept;
  let measured: Measured = {};
  try {
    g.font = `${PROBE}px ${FONT_STACK}`;
    const m = g.measureText(text);
    measured = { width: m.width, actualBoundingBoxAscent: m.actualBoundingBoxAscent, actualBoundingBoxDescent: m.actualBoundingBoxDescent };
  } catch { /* sized from the letter count instead */ }
  if (measures.size > 24) measures.clear();
  measures.set(key, measured);
  return measured;
}

/**
 * Draws one whole frame for a look onto `g`: the clip, the darkening and the word in front.
 * Any clip already set on `g` is respected. Throws when the canvas cannot draw.
 */
export function drawDayLook(g: CanvasRenderingContext2D, w: number, h: number, f: DayLookFrame) {
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  g.drawImage(f.source, 0, 0, w, h);
  if (f.look === "none") return;
  g.fillStyle = `rgba(0,0,0,${FRONT_DIM})`;
  g.fillRect(0, 0, w, h);
  const text = f.word.trim();
  if (!text) return;
  if (dayFontState() !== "ready") void loadDayFont();
  const runs = wordRuns(f.look, text, w, h, f.view ?? FULL_VIEW, measureOn(g, text));
  for (const run of runs) {
    g.save();
    try {
      g.font = `${run.size}px ${FONT_STACK}`;
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.globalAlpha = run.alpha;
      g.translate(run.x, run.top);
      g.scale(1, run.stretch);
      if (run.mode === "fill") {
        g.fillStyle = f.color;
        g.fillText(text, 0, run.ascent);
      } else {
        g.strokeStyle = f.color;
        g.lineWidth = run.lineWidth;
        g.lineJoin = "round";
        g.strokeText(text, 0, run.ascent);
      }
    } finally {
      g.restore();
    }
  }
  g.globalAlpha = 1;
}

/**
 * Whether this canvas really puts text on its pixels: draws a word and reads one row back.
 * `null` when the pixels cannot be read (then the canvas is trusted). Leaves the canvas clear.
 */
export function canvasDraws(g: CanvasRenderingContext2D, w: number, h: number): { ok: boolean | null; error: unknown } {
  try {
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#FFFFFF";
    g.font = `bold ${Math.max(16, Math.round(h * 0.2))}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("DAY", w / 2, h / 2);
    g.restore();
  } catch (error) {
    return { ok: false, error };
  }
  try {
    const row = g.getImageData(0, Math.floor(h / 2), w, 1).data;
    let ink = false;
    for (let i = 3; i < row.length; i += 4) if ((row[i] ?? 0) > 0) { ink = true; break; }
    g.clearRect(0, 0, w, h);
    return { ok: ink, error: ink ? null : new Error("text drawn on the canvas left no pixels") };
  } catch {
    try { g.clearRect(0, 0, w, h); } catch { /* nothing to clear */ }
    return { ok: null, error: null };
  }
}

/** What the hidden readout shows about the drawing. */
export type DayDrawReport = {
  /** `getContext("2d")` gave nothing. */
  contextNull: boolean;
  canvasW: number; canvasH: number;
  clipW: number; clipH: number;
  dpr: number;
  mode: "canvas" | "overlay";
  error: string | null;
};

export const errorText = (error: unknown): string => (error instanceof Error ? `${error.name}: ${error.message}` : String(error));

export function drawReadout(r: DayDrawReport, font: string): string[] {
  return [
    "cutout: off (word in front)",
    `drawing: ${r.mode === "canvas" ? "canvas" : "plain overlay (canvas could not draw)"}`,
    `getContext: ${r.contextNull ? "null" : "ok"}`,
    `canvas: ${r.canvasW} x ${r.canvasH}`,
    `clip: ${r.clipW} x ${r.clipH}`,
    `devicePixelRatio: ${r.dpr}`,
    `font: ${font === "ready" ? "loaded" : font}`,
    `draw error: ${r.error ?? "none"}`,
  ];
}

/** Bebas Neue's capitals start this share of the font size below the top of a line-height 1 box. */
export const CAP_TOP = 0.1;
