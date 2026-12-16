/**
 * The check-in "Day" looks (new version only): the word, color and swipe rules
 * are pure. The web app draws every look with the word in front through
 * `day-look-draw.ts` (preview, circles and baked file). The cutout renderer
 * below (`createDayRenderer`) is not used on the web for now.
 */
import { createCutoutHold, judgeCutout, WORD_LIMIT, wordHidden, type Band, type CutoutMask, type CutoutReason } from "@/lib/person-segmenter";
import { FOCUSES, type FocusKey } from "@/lib/workout-match";

export type DayLook = "none" | "solid" | "outline" | "inset" | "stack";
export const DAY_LOOKS: readonly { key: DayLook; name: string }[] = [
  { key: "none", name: "None" },
  { key: "solid", name: "Solid" },
  { key: "outline", name: "Outline" },
  { key: "inset", name: "Inset" },
  { key: "stack", name: "Stack" },
];
export const lookAt = (index: number): DayLook => DAY_LOOKS[index]?.key ?? "none";

export const DEFAULT_WORD = "GYM DAY";
export const WORD_MAX = 18;
export const FALLBACK_COLOR = "#E8B888";
export const CREAM = "#E2D6BA";
export const FIXED_COLORS = [
  { color: "#EADABD", label: "Cream" },
  { color: "#A3241C", label: "Red" },
  { color: "#2C4F8F", label: "Navy blue" },
  { color: "#8F9360", label: "Olive green" },
  { color: "#FFFFFF", label: "White" },
  { color: "#7C3AED", label: "Purple" },
] as const;

export function wordColors(sampled: readonly [string, string]) {
  const kept: { color: string; label: string }[] = [];
  const near = (a: string, b: string) => {
    const rgb = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
    const other = rgb(b);
    return rgb(a).reduce((sum, channel, i) => sum + (channel - (other[i] ?? 0)) ** 2, 0) < 40 ** 2;
  };
  sampled.forEach((color, i) => {
    if ([...FIXED_COLORS, ...kept].some((entry) => near(color, entry.color))) return;
    kept.push({ color, label: `Color ${i + 1} from your clip` });
  });
  return [...kept, ...FIXED_COLORS];
}
export const DAY_FONT = '"Bebas Neue"';

// ---------- The word ----------

const LEGACY_LABEL: Record<string, string> = { back_bis: "BACK", chest_tris: "CHEST" };

/** "BACK", "FULL BODY"; retired pairs keep their first part. */
export function focusLabel(key: string): string | null {
  const legacy = LEGACY_LABEL[key];
  if (legacy) return legacy;
  const focus = FOCUSES.find((f) => f.key === key);
  return focus ? focus.title.toUpperCase() : null;
}

/** The default word: the first known focus + " DAY", else "GYM DAY". */
export function dayWord(focus: readonly string[]): string {
  for (const key of focus) {
    const label = focusLabel(key);
    if (label) return `${label} DAY`;
  }
  return DEFAULT_WORD;
}

/** The chips in the word sheet: all 12 picker focuses. */
export const WORD_CHIPS: readonly { key: FocusKey; label: string; word: string }[] = FOCUSES.map((f) => ({
  key: f.key,
  label: f.title,
  word: `${f.title.toUpperCase()} DAY`,
}));

const TITLE_PATTERNS: readonly [FocusKey, RegExp][] = [
  ["full", /\bfull[\s-]?body\b/i],
  ["push", /\bpush\b(?![\s-]?ups?\b)/i],
  ["pull", /\bpull\b(?![\s-]?ups?\b)/i],
  ["legs", /\blegs?\b/i],
  ["chest", /\bchest\b/i],
  ["back", /\bback\b/i],
  ["shoulders", /\bshoulders?\b/i],
  ["arms", /\barms?\b/i],
  ["biceps", /\b(biceps?|bis)\b/i],
  ["triceps", /\b(triceps?|tris)\b/i],
  ["glutes", /\bglutes?\b/i],
  ["core", /\b(core|abs)\b/i],
];

/**
 * The focuses named in a workout or plan title, in the order they appear
 * ("Back & Biceps Builder" -> back, biceps). The attached workout only carries
 * its title, and matched workouts are named after their focus.
 */
export function titleFocus(title: string | null | undefined): FocusKey[] {
  if (!title) return [];
  const found: { key: FocusKey; at: number }[] = [];
  for (const [key, pattern] of TITLE_PATTERNS) {
    const at = title.search(pattern);
    if (at >= 0) found.push({ key, at });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.key);
}

/** Typed words: one line, uppercase, at most 18 characters. " DAY" is never added. */
export function cleanWord(input: string): string {
  return input.replace(/\s+/g, " ").replace(/^ /, "").toUpperCase().slice(0, WORD_MAX);
}

/** Inset keeps its cream word until the member picks a color themselves. */
export function lookColor(look: DayLook, color: string, chosen: boolean): string {
  return look === "inset" && !chosen ? CREAM : color;
}

// ---------- Swiping ----------

/** Where a released swipe lands: past 30% of the width or a quick flick moves one look, else it snaps back. */
export function swipeTarget(input: { index: number; count: number; dx: number; width: number; velocity: number }): number {
  const { index, count, dx, width, velocity } = input;
  if (!dx || width <= 0) return index;
  const next = index + (dx < 0 ? 1 : -1);
  if (next < 0 || next >= count) return index;
  const far = Math.abs(dx) >= width * 0.3;
  const flick = Math.abs(velocity) >= 0.5 && Math.abs(dx) >= 24 && Math.sign(velocity) === Math.sign(dx);
  return far || flick ? next : index;
}

// ---------- Color from the clip ----------

function toHsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max / 255];
}

function toHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const hex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
}

/**
 * The two most vivid bright colors in a frame (RGBA pixels of a small
 * downscale): k-means clusters ranked by saturation x brightness, then
 * boosted (saturation x1.5, brightness x1.15). Dull or dark frames fall back.
 */
export function vividColors(rgba: ArrayLike<number>, k = 6): [string, string] {
  const count = Math.floor(rgba.length / 4);
  const picked: string[] = [];
  if (count >= k) {
    const centers: [number, number, number][] = [];
    for (let i = 0; i < k; i++) {
      const p = Math.floor(((i + 0.5) * count) / k) * 4;
      centers.push([rgba[p] ?? 0, rgba[p + 1] ?? 0, rgba[p + 2] ?? 0]);
    }
    const sizes = new Array<number>(k).fill(0);
    for (let round = 0; round < 8; round++) {
      const sums = centers.map(() => [0, 0, 0, 0] as [number, number, number, number]);
      for (let i = 0; i < count; i++) {
        const r = rgba[i * 4] ?? 0, g = rgba[i * 4 + 1] ?? 0, b = rgba[i * 4 + 2] ?? 0;
        let best = 0, bestD = Infinity;
        for (let c = 0; c < k; c++) {
          const center = centers[c];
          if (!center) continue;
          const d = (r - center[0]) ** 2 + (g - center[1]) ** 2 + (b - center[2]) ** 2;
          if (d < bestD) { bestD = d; best = c; }
        }
        const sum = sums[best];
        if (sum) { sum[0] += r; sum[1] += g; sum[2] += b; sum[3] += 1; }
      }
      sums.forEach((sum, c) => {
        sizes[c] = sum[3];
        if (sum[3] > 0) centers[c] = [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]];
      });
    }
    const ranked = centers
      .map((center, c) => ({ hsv: toHsv(center[0], center[1], center[2]), size: sizes[c] ?? 0 }))
      .filter((c) => c.size >= count * 0.02 && c.hsv[2] >= 0.45 && c.hsv[1] >= 0.18)
      .sort((a, b) => b.hsv[1] * b.hsv[2] - a.hsv[1] * a.hsv[2]);
    for (const c of ranked) {
      const hex = toHex(c.hsv[0], Math.min(1, c.hsv[1] * 1.5), Math.min(1, c.hsv[2] * 1.15));
      if (!picked.includes(hex)) picked.push(hex);
      if (picked.length === 2) break;
    }
  }
  return [picked[0] ?? FALLBACK_COLOR, picked[1] ?? (picked[0] ? FALLBACK_COLOR : CREAM)];
}

/** Sample the two clip colors from whatever the element shows right now. */
export function sampleColors(source: CanvasImageSource, scratch?: HTMLCanvasElement | null): [string, string] {
  try {
    const c = scratch ?? document.createElement("canvas");
    c.width = 36;
    c.height = 64;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return [FALLBACK_COLOR, CREAM];
    g.drawImage(source, 0, 0, 36, 64);
    return vividColors(g.getImageData(0, 0, 36, 64).data);
  } catch {
    return [FALLBACK_COLOR, CREAM];
  }
}

// ---------- Drawing ----------

/** The part of the frame the screen shows (the preview covers the screen, so a wide clip loses its sides), as 0..1 fractions. */
export type DayView = { left: number; right: number; top: number; bottom: number };
export const FULL_VIEW: DayView = { left: 0, right: 1, top: 0, bottom: 1 };

/** What an object-cover box of `boxW` x `boxH` shows of a `frameW` x `frameH` frame. */
export function visibleView(frameW: number, frameH: number, boxW: number, boxH: number): DayView {
  if (!(frameW > 0 && frameH > 0 && boxW > 0 && boxH > 0)) return FULL_VIEW;
  const cover = Math.max(boxW / frameW, boxH / frameH);
  const cropX = Math.max(0, (1 - boxW / cover / frameW) / 2);
  const cropY = Math.max(0, (1 - boxH / cover / frameH) / 2);
  return { left: cropX, right: 1 - cropX, top: cropY, bottom: 1 - cropY };
}

export type DayFrame = {
  source: CanvasImageSource;
  look: DayLook;
  word: string;
  /** Already resolved with `lookColor`. */
  color: string;
  /** What the cutout found in this frame; null (or a cutout that hides the look) puts the word in front. */
  mask: CutoutMask | null;
  /** The cutout could not load: the word stays in front, a little lighter. */
  cutoutFailed: boolean;
  /** What the preview shows of the frame; the baked file gets the same one so the word lands where it was seen. */
  view?: DayView;
};

/** What the renderer did with the cutout on the last frame of a look (for the hidden readout). */
export type DayDebug = {
  /** Share of the frame marked as the person, or null with no cutout. */
  coverage: number | null;
  /** Share of the word's own area marked as the person. */
  band: number | null;
  /** Share of the word's own pixels the person would cover (the cutout that was judged last). */
  hidden: number | null;
  /** "mask" = this frame's cutout, "held" = the last good one, "front" = word in front. */
  used: "mask" | "held" | "front";
  reason: CutoutReason | "loading" | "failed" | "draw-error";
};

/** The readout line for what happened to the cutout on the last frame. */
export function cutoutNote(d: DayDebug | null): string {
  if (!d) return "mask used: n/a";
  if (d.used === "mask") return "mask used: yes";
  if (d.used === "held") return `mask used: no, held last good (${d.reason})`;
  if (d.reason === "word") return `word in front: word would be ${Math.round((d.hidden ?? 1) * 100)}% hidden`;
  return `mask used: no, word in front (${d.reason})`;
}

export type FontState = "pending" | "ready" | "missing";
let fontState: FontState = "pending";
export const dayFontState = (): FontState => fontState;
let fontLoad: Promise<boolean> | null = null;
let fontTriedAt = 0;

/**
 * Loads Bebas Neue and says whether it really arrived. `document.fonts.check` can say yes too early on
 * iPhone, so the word layers are keyed on this result instead; until then the fallback face draws.
 */
export function loadDayFont(): Promise<boolean> {
  if (fontState === "ready") return Promise.resolve(true);
  if (fontLoad) return fontLoad;
  if (typeof document === "undefined" || !document.fonts?.load) return Promise.resolve(false);
  const now = Date.now();
  if (fontState === "missing" && now - fontTriedAt < 2000) return Promise.resolve(false);
  fontTriedAt = now;
  fontLoad = document.fonts.load(`100px ${DAY_FONT}`, "GYM DAY 0123456789").then(
    (faces) => faces.length > 0,
    () => false,
  ).then((ok) => {
    if (!ok && fontState !== "missing") console.warn("[day-look] Bebas Neue is not loaded yet; drawing the word with the fallback face");
    fontState = ok ? "ready" : "missing";
    fontLoad = null;
    return ok;
  });
  return fontLoad;
}

export const FONT_STACK = `${DAY_FONT}, "Arial Narrow", Impact, sans-serif`;
const PLAIN_FONT = "bold|sans-serif";
const cssFont = (size: number, font: string) => (font.startsWith("bold|") ? `bold ${size}px ${font.slice(5)}` : `${size}px ${font}`);
const WORD_WIDTH = 0.77;
/** On a clip wider than the screen the word also stays inside what the screen shows. */
const WORD_VISIBLE = 0.92;
export const WORD_CENTER = 0.22;
const STRETCH = 1.8;
export const STACK_ROWS = 7;
/** How much the clip is darkened when the word sits in front (behind the person it is 0.45 on the background). */
export const FRONT_DIM = 0.3;
/** Words are measured at this size, then fitted to the frame. */
export const PROBE = 200;

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export type Measured = { width?: number; actualBoundingBoxAscent?: number; actualBoundingBoxDescent?: number };

/**
 * Where a word goes on its own canvas. The fit uses the advance width only: Safari can report the ink
 * box as 0, negative or missing, which used to size the canvas to nothing or push the text off it.
 * The text is drawn centered (`textAlign: "center"` at `cx`), with a generous margin all round.
 */
export function glyphBox(m: Measured, chars: number, width: number, pad: number, height?: number) {
  const positive = (n: number | undefined) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);
  const advance = positive(m.width) || PROBE * 0.42 * Math.max(1, chars);
  const size = Math.max(1, (PROBE * Math.max(1, width)) / advance);
  const k = size / PROBE;
  const ascent = Math.min(size * 1.1, Math.max(size * 0.5, (positive(m.actualBoundingBoxAscent) || PROBE * 0.7) * k));
  const descent = Math.min(size * 0.35, positive(m.actualBoundingBoxDescent) * k);
  const textHeight = ascent + descent;
  const stretch = height && height > 0 ? height / textHeight : STRETCH;
  const margin = Math.ceil(Math.max(0, pad) + size * 0.12);
  return {
    size, stretch, ascent, margin,
    canvasWidth: Math.ceil(width + margin * 2),
    canvasHeight: Math.ceil(textHeight * stretch + margin * 2),
    cx: (width + margin * 2) / 2,
  };
}

/** The word on one line, fitted to `width`, stretched tall; `height` overrides the 1.8x stretch (Stack rows). */
function wordGlyph(word: string, color: string, width: number, pad: number, soft: number, font: string, height?: number): HTMLCanvasElement {
  const probe = makeCanvas(1, 1).getContext("2d");
  let measured: Measured = {};
  if (probe) {
    probe.font = cssFont(PROBE, font);
    try { measured = probe.measureText(word); } catch { /* sized from the letter count instead */ }
  }
  const box = glyphBox(measured, word.length, width, pad, height);
  const c = makeCanvas(box.canvasWidth, box.canvasHeight);
  const g = c.getContext("2d");
  if (!g) return c;
  g.font = cssFont(box.size, font);
  g.textBaseline = "alphabetic";
  g.textAlign = "center";
  g.fillStyle = color;
  if (soft > 0) {
    g.shadowColor = color;
    g.shadowBlur = soft;
  }
  g.translate(box.cx, box.margin);
  g.scale(1, box.stretch);
  g.fillText(word, 0, box.ascent);
  return c;
}

/** An even outline around a glyph: the glyph grown by `r`, minus itself. */
function outlineOf(glyph: HTMLCanvasElement, r: number): HTMLCanvasElement {
  const c = makeCanvas(glyph.width, glyph.height);
  const g = c.getContext("2d");
  if (!g) return c;
  const steps = 24;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    g.drawImage(glyph, Math.cos(a) * r, Math.sin(a) * r);
  }
  g.globalCompositeOperation = "destination-out";
  g.drawImage(glyph, 0, 0);
  g.drawImage(glyph, 0, 0);
  return c;
}

let grain: HTMLCanvasElement | null = null;
function grainTile(): HTMLCanvasElement {
  if (grain) return grain;
  const c = makeCanvas(96, 96);
  const g = c.getContext("2d");
  if (g) {
    const img = g.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() < 0.5 ? 0 : 255;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = Math.floor(Math.random() * 70);
    }
    g.putImageData(img, 0, 0);
  }
  grain = c;
  return c;
}

/** How wide the word is: 77% of the frame, or 92% of what the screen shows when that is narrower. */
export function wordWidth(w: number, view: DayView = FULL_VIEW): number {
  return Math.max(1, Math.min(w * WORD_WIDTH, (view.right - view.left) * w * WORD_VISIBLE));
}

/** Where the word roughly sits, used only when its drawn pixels cannot be read back. */
export function wordBand(look: DayLook, word: string, w: number, h: number, view: DayView = FULL_VIEW): Band {
  const width = wordWidth(w, view) / Math.max(1, w);
  const mid = (view.left + view.right) / 2;
  const left = Math.max(0, mid - width / 2);
  const right = Math.min(1, mid + width / 2);
  if (look === "stack") return { left, right, top: 0, bottom: 1 };
  const tall = (wordWidth(w, view) / (0.4 * Math.max(1, word.trim().length))) * 0.7 * STRETCH;
  const half = Math.min(0.2, tall / Math.max(1, h) / 2);
  return { left, right, top: Math.max(0, WORD_CENTER - half), bottom: Math.min(1, WORD_CENTER + half) };
}

/** The word's pixels are compared with the person on a grid this fine. */
export const WORD_GRID = 96;

/**
 * Where a word layer has ink: the box around it (shares of the layer) and how solid each cell of a
 * WORD_GRID x WORD_GRID grid is; null when it cannot be read or is empty.
 */
function inkOf(c: HTMLCanvasElement): { band: Band; alpha: Uint8Array } | null {
  try {
    const n = WORD_GRID;
    const g = makeCanvas(n, n).getContext("2d", { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(c, 0, 0, n, n);
    const data = g.getImageData(0, 0, n, n).data;
    const alpha = new Uint8Array(n * n);
    let x0 = n, x1 = -1, y0 = n, y1 = -1;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        alpha[y * n + x] = data[(y * n + x) * 4 + 3] ?? 0;
        if ((data[(y * n + x) * 4 + 3] ?? 0) <= 8) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) return null;
    return { band: { left: x0 / n, right: (x1 + 1) / n, top: y0 / n, bottom: (y1 + 1) / n }, alpha };
  } catch {
    return null;
  }
}

/** True when anything at all was drawn on the canvas (false only when we can read it and it is empty). */
function hasInk(c: HTMLCanvasElement): boolean {
  try {
    const n = 64;
    const g = makeCanvas(n, n).getContext("2d", { willReadFrequently: true });
    if (!g) return true;
    g.drawImage(c, 0, 0, n, n);
    const data = g.getImageData(0, 0, n, n).data;
    for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 0) return true;
    return false;
  } catch {
    return true;
  }
}

function paintWord(g: CanvasRenderingContext2D, look: DayLook, text: string, color: string, w: number, h: number, view: DayView, font: string, plain: boolean) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, w, h);
  const soft = plain ? 0 : Math.max(0.5, (0.8 * w) / 390);
  const width = wordWidth(w, view);
  const mid = ((view.left + view.right) / 2) * w;
  if (look === "stack") {
    const row = h / STACK_ROWS;
    const stroke = Math.max(1, w * 0.004);
    const pad = Math.ceil(stroke + soft * 2 + 2);
    const glyph = wordGlyph(text, color, width, pad, soft, font, row * 0.78);
    const outline = outlineOf(glyph, stroke);
    for (let i = 0; i < STACK_ROWS; i++) {
      const solid = i === 2;
      g.globalAlpha = solid ? 1 : 0.75;
      g.drawImage(solid ? glyph : outline, mid - glyph.width / 2, row * (i + 0.5) - glyph.height / 2);
    }
    g.globalAlpha = 1;
  } else {
    const stroke = Math.max(1.5, w * 0.01);
    const pad = Math.ceil(stroke + soft * 2 + 2);
    const glyph = wordGlyph(text, color, width, pad, soft, font);
    g.drawImage(look === "outline" ? outlineOf(glyph, stroke) : glyph, mid - glyph.width / 2, h * WORD_CENTER - glyph.height / 2);
  }
  if (plain) return;
  // Very light grain, only where the word is.
  const pattern = g.createPattern(grainTile(), "repeat");
  if (pattern) {
    g.globalCompositeOperation = "source-atop";
    g.globalAlpha = 0.22;
    g.fillStyle = pattern;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }
}

let warnedBlank = false;

/**
 * The word for one look on a see-through layer the size of the frame. If the styled drawing comes out
 * empty it is drawn again plainly with the system face, so a look never shows without its word.
 */
export function wordLayer(look: DayLook, word: string, color: string, w: number, h: number, view: DayView = FULL_VIEW): { layer: HTMLCanvasElement; blank: boolean } {
  const layer = makeCanvas(w, h);
  const g = layer.getContext("2d");
  const text = word.trim();
  if (!g || !text) return { layer, blank: false };
  let drawn = false;
  try {
    paintWord(g, look, text, color, w, h, view, FONT_STACK, false);
    drawn = hasInk(layer);
  } catch (error) {
    console.warn("[day-look] drawing the word failed", error);
  }
  if (!drawn) {
    if (!warnedBlank) console.warn("[day-look] the word came out empty; drawing it again with the system face");
    warnedBlank = true;
    try {
      paintWord(g, look, text, color, w, h, view, PLAIN_FONT, true);
      drawn = hasInk(layer);
    } catch (error) {
      console.warn("[day-look] drawing the plain word failed", error);
    }
  }
  return { layer, blank: !drawn };
}

/** One renderer per canvas: it keeps the scratch canvases and the drawn words between frames. */
export function createDayRenderer() {
  let small: HTMLCanvasElement | null = null;
  let blurred: HTMLCanvasElement | null = null;
  let person: HTMLCanvasElement | null = null;
  /** `ink` is the word's own pixels on the WORD_GRID; `rows` is how many times the word repeats down the frame. */
  type Word = { layer: HTMLCanvasElement; band: Band | null; ink: Uint8Array | null; rows: number };
  const words = new Map<string, Word>();
  type LookState = { hold: ReturnType<typeof createCutoutHold>; held: HTMLCanvasElement | null; heldGrid: Uint8Array | null; stamp: number; step: "mask" | "held" | "front" };
  const looks = new Map<DayLook, LookState>();
  const debug = new Map<DayLook, DayDebug>();
  let warnedDraw = false;

  const sized = (c: HTMLCanvasElement | null, w: number, h: number) => {
    if (c && c.width === w && c.height === h) return c;
    return makeCanvas(w, h);
  };

  // A layer that came out empty is never kept: it is tried again a moment later.
  let empty: { key: string; layer: HTMLCanvasElement; at: number } | null = null;

  function layerFor(f: DayFrame, w: number, h: number): Word {
    if (fontState !== "ready") void loadDayFont();
    const view = f.view ?? FULL_VIEW;
    const key = `${f.look}|${f.word}|${f.color}|${w}|${h}|${fontState}|${view.left.toFixed(3)}|${view.right.toFixed(3)}`;
    const kept = words.get(key);
    if (kept) return kept;
    const now = Date.now();
    const rows = f.look === "stack" ? STACK_ROWS : 1;
    if (empty && empty.key === key && now - empty.at < 500) return { layer: empty.layer, band: null, ink: null, rows };
    const made = wordLayer(f.look, f.word, f.color, w, h, view);
    if (made.blank) {
      empty = { key, layer: made.layer, at: now };
      return { layer: made.layer, band: null, ink: null, rows };
    }
    empty = null;
    if (words.size > 8) words.clear();
    // The word's own area: where its pixels landed, or the rough spot when they cannot be read back.
    const ink = f.word.trim() ? inkOf(made.layer) : null;
    const word: Word = { layer: made.layer, band: f.word.trim() ? ink?.band ?? wordBand(f.look, f.word, w, h, view) : null, ink: ink?.alpha ?? null, rows };
    words.set(key, word);
    return word;
  }

  /**
   * The cutout to draw the person with, or null to put the word in front. A cutout that covers most of
   * the frame, most of the word's area, or more than 35% of the word's own pixels would paint the clip
   * back over the look and leave it looking like None.
   */
  function cutoutFor(f: DayFrame, word: Word): HTMLCanvasElement | null {
    const found = f.mask;
    if (!found) {
      debug.set(f.look, { coverage: null, band: null, hidden: null, used: "front", reason: f.cutoutFailed ? "failed" : "loading" });
      return null;
    }
    let state = looks.get(f.look);
    if (!state) {
      state = { hold: createCutoutHold(), held: null, heldGrid: null, stamp: -1, step: "front" };
      looks.set(f.look, state);
    }
    // How much of the word's own pixels a cutout would cover; one that cannot be measured counts as hiding it.
    const hides = (person: Uint8Array | null) => (word.ink ? (person ? wordHidden(word.ink, person, WORD_GRID, word.rows) : Number.NaN) : null);
    const inBand = word.band ? found.coverageIn(word.band) : null;
    const grid = word.ink ? found.grid(WORD_GRID) : null;
    const hidden = hides(grid);
    const verdict = judgeCutout(found.coverage, inBand, hidden);
    // The same frame drawn again (a paused clip, a photo) keeps its place in the hold instead of using it up.
    if (state.stamp !== found.stamp) {
      state.stamp = found.stamp;
      state.step = state.hold.step(verdict.usable);
      if (state.step === "mask") {
        const from = found.canvas;
        if (!state.held || state.held.width !== from.width || state.held.height !== from.height) state.held = makeCanvas(from.width, from.height);
        const hg = state.held.getContext("2d");
        if (hg) {
          hg.globalCompositeOperation = "copy";
          hg.drawImage(from, 0, 0);
        }
        state.heldGrid = grid ? grid.slice() : found.grid(WORD_GRID)?.slice() ?? null;
      }
    }
    // This frame's cutout is judged against the word being drawn now, whatever an earlier draw decided.
    if (verdict.usable) {
      debug.set(f.look, { coverage: found.coverage, band: inBand, hidden, used: "mask", reason: "ok" });
      return found.canvas;
    }
    // The last good cutout is only reused while it still leaves this word readable.
    if (state.step === "held" && state.held) {
      const heldHidden = hides(state.heldGrid);
      if (heldHidden === null || heldHidden <= WORD_LIMIT) {
        debug.set(f.look, { coverage: found.coverage, band: inBand, hidden, used: "held", reason: verdict.reason });
        return state.held;
      }
      debug.set(f.look, { coverage: found.coverage, band: inBand, hidden: heldHidden, used: "front", reason: "word" });
      return null;
    }
    debug.set(f.look, { coverage: found.coverage, band: inBand, hidden, used: "front", reason: verdict.reason });
    return null;
  }

  /** The word in front of a visibly darkened clip: the person stays sharp without a cutout, and the look never reads as None. */
  function drawFront(g: CanvasRenderingContext2D, w: number, h: number, f: DayFrame, layer: HTMLCanvasElement) {
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.drawImage(f.source, 0, 0, w, h);
    g.fillStyle = `rgba(0,0,0,${FRONT_DIM})`;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = f.cutoutFailed ? 0.85 : 0.92;
    g.drawImage(layer, 0, 0);
    g.globalAlpha = 1;
  }

  /** Draws the whole frame for one look; any clip already set on `g` is respected. */
  function draw(g: CanvasRenderingContext2D, w: number, h: number, f: DayFrame) {
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    if (f.look === "none") {
      g.drawImage(f.source, 0, 0, w, h);
      return;
    }
    const word = layerFor(f, w, h);
    const cutout = cutoutFor(f, word);
    if (cutout) {
      try {
        drawBehind(g, w, h, f, word.layer, cutout);
        return;
      } catch (error) {
        // A cutout frame that cannot be drawn still gets the look: the word goes in front.
        if (!warnedDraw) console.warn("[day-look] the cutout could not be drawn; the word goes in front", error);
        warnedDraw = true;
        const was = debug.get(f.look);
        debug.set(f.look, { coverage: was?.coverage ?? null, band: was?.band ?? null, hidden: was?.hidden ?? null, used: "front", reason: "draw-error" });
      }
    }
    drawFront(g, w, h, f, word.layer);
  }

  function drawBehind(g: CanvasRenderingContext2D, w: number, h: number, f: DayFrame, layer: HTMLCanvasElement, cutout: HTMLCanvasElement) {
    // Background: the clip, blurred sideways and darkened to about 55%.
    const bw = Math.max(16, Math.round(w / 10));
    const bh = Math.max(16, Math.round(h / 10));
    small = sized(small, bw, bh);
    blurred = sized(blurred, bw, bh);
    const sg = small.getContext("2d");
    const bg = blurred.getContext("2d");
    if (sg && bg) {
      sg.drawImage(f.source, 0, 0, bw, bh);
      bg.globalAlpha = 1;
      bg.drawImage(small, 0, 0);
      const taps = 11;
      const reach = bw * 0.07;
      for (let i = 0; i < taps; i++) {
        bg.globalAlpha = 1 / (i + 2);
        bg.drawImage(small, (i / (taps - 1) - 0.5) * 2 * reach, 0);
      }
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.drawImage(blurred, 0, 0, w, h);
    } else {
      g.drawImage(f.source, 0, 0, w, h);
    }
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.fillRect(0, 0, w, h);

    // The word, behind the person when the cutout is ready.
    g.globalAlpha = 0.92;
    g.drawImage(layer, 0, 0);
    g.globalAlpha = 1;

    person = sized(person, w, h);
    const pg = person.getContext("2d");
    if (pg) {
      pg.globalCompositeOperation = "source-over";
      pg.clearRect(0, 0, w, h);
      pg.imageSmoothingEnabled = true;
      pg.imageSmoothingQuality = "high";
      pg.drawImage(cutout, 0, 0, w, h);
      pg.globalCompositeOperation = "source-in";
      pg.drawImage(f.source, 0, 0, w, h);
      g.drawImage(person, 0, 0);
    }
  }

  return { draw, debug: (look: DayLook): DayDebug | null => debug.get(look) ?? null };
}
