/**
 * The check-in "Day" looks (new version only): the word, color and swipe rules
 * are pure; the drawing runs on a canvas over the clip and is shared by the
 * live preview and the baked file, so what is posted is what was shown.
 */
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
export const FIXED_COLORS = ["#FFFFFF", "#7C3AED"] as const;
export const DAY_FONT = '"Bebas Neue"';
export const HINT_KEY = "pactara:day-filter-hint";
export const HINT_TIMES = 3;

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

/** The hint shows the first 3 times someone reaches the screen. */
export function showSwipeHint(timesSeen: number): boolean {
  return timesSeen < HINT_TIMES;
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
export function sampleColors(source: CanvasImageSource): [string, string] {
  try {
    const c = document.createElement("canvas");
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

/** The Inset look's small frame (outer edge, border included): lower left of what the screen shows, never outside the frame. */
export function insetBox(w: number, h: number, view: DayView = FULL_VIEW): { x: number; y: number; w: number; h: number; border: number; radius: number } {
  const s = w / 1080;
  const border = 6 * s;
  const vx = view.left * w;
  const vy = view.top * h;
  const vw = Math.max(1, (view.right - view.left) * w);
  const vh = Math.max(1, (view.bottom - view.top) * h);
  // 23% of the frame, but never more than 42% of the visible width or 30% of the visible height.
  const iw = Math.min(w * 0.23, vw * 0.42, (vh * 0.3 * w) / h);
  const ih = (iw * h) / w;
  const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), Math.max(lo, hi));
  const x = clamp(vx + vw * 0.05, border, w - iw - border);
  const y = clamp(vy + vh * 0.87 - ih, border, h - ih - border);
  return { x, y, w: iw, h: ih, border, radius: 28 * s * (iw / (w * 0.23)) };
}

export type DayFrame = {
  source: CanvasImageSource;
  look: DayLook;
  word: string;
  /** Already resolved with `lookColor`. */
  color: string;
  /** The person as an alpha mask; null puts the word in front. */
  mask: HTMLCanvasElement | null;
  /** The cutout could not load: the word stays in front, a little lighter. */
  cutoutFailed: boolean;
  /** What the preview shows of the frame; the baked file gets the same one so the word and inset land where they were seen. */
  view?: DayView;
};

type FontState = "pending" | "ready" | "missing";
let fontState: FontState = "pending";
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

const FONT_STACK = `${DAY_FONT}, "Arial Narrow", Impact, sans-serif`;
const PLAIN_FONT = "bold|sans-serif";
const cssFont = (size: number, font: string) => (font.startsWith("bold|") ? `bold ${size}px ${font.slice(5)}` : `${size}px ${font}`);
const WORD_WIDTH = 0.77;
/** On a clip wider than the screen the word also stays inside what the screen shows. */
const WORD_VISIBLE = 0.92;
const WORD_CENTER = 0.22;
const STRETCH = 1.8;
const STACK_ROWS = 7;
const PROBE = 200;

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function roundedRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + q, y);
  g.arcTo(x + w, y, x + w, y + h, q);
  g.arcTo(x + w, y + h, x, y + h, q);
  g.arcTo(x, y + h, x, y, q);
  g.arcTo(x, y, x + w, y, q);
  g.closePath();
}

type Measured = { width?: number; actualBoundingBoxAscent?: number; actualBoundingBoxDescent?: number };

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
  const words = new Map<string, HTMLCanvasElement>();

  const sized = (c: HTMLCanvasElement | null, w: number, h: number) => {
    if (c && c.width === w && c.height === h) return c;
    return makeCanvas(w, h);
  };

  // A layer that came out empty is never kept: it is tried again a moment later.
  let empty: { key: string; layer: HTMLCanvasElement; at: number } | null = null;

  function layerFor(f: DayFrame, w: number, h: number): HTMLCanvasElement {
    if (fontState !== "ready") void loadDayFont();
    const view = f.view ?? FULL_VIEW;
    const key = `${f.look}|${f.word}|${f.color}|${w}|${h}|${fontState}|${view.left.toFixed(3)}|${view.right.toFixed(3)}`;
    const kept = words.get(key);
    if (kept) return kept;
    const now = Date.now();
    if (empty && empty.key === key && now - empty.at < 500) return empty.layer;
    const made = wordLayer(f.look, f.word, f.color, w, h, view);
    if (made.blank) {
      empty = { key, layer: made.layer, at: now };
      return made.layer;
    }
    empty = null;
    if (words.size > 8) words.clear();
    words.set(key, made.layer);
    return made.layer;
  }

  /** Draws the whole frame for one look; any clip already set on `g` is respected. */
  function draw(g: CanvasRenderingContext2D, w: number, h: number, f: DayFrame) {
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    if (f.look === "none") {
      g.drawImage(f.source, 0, 0, w, h);
      return;
    }
    if (!f.mask) {
      // No cutout (still loading, or it failed): the person must stay sharp, so the clip is only
      // dimmed a little and the word sits in front.
      g.drawImage(f.source, 0, 0, w, h);
      g.fillStyle = "rgba(0,0,0,0.18)";
      g.fillRect(0, 0, w, h);
      g.globalAlpha = f.cutoutFailed ? 0.85 : 0.92;
      g.drawImage(layerFor(f, w, h), 0, 0);
      g.globalAlpha = 1;
      drawInset(g, w, h, f);
      return;
    }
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
    g.drawImage(layerFor(f, w, h), 0, 0);
    g.globalAlpha = 1;

    person = sized(person, w, h);
    const pg = person.getContext("2d");
    if (pg) {
      pg.globalCompositeOperation = "source-over";
      pg.clearRect(0, 0, w, h);
      pg.imageSmoothingEnabled = true;
      pg.imageSmoothingQuality = "high";
      pg.drawImage(f.mask, 0, 0, w, h);
      pg.globalCompositeOperation = "source-in";
      pg.drawImage(f.source, 0, 0, w, h);
      g.drawImage(person, 0, 0);
    }
    drawInset(g, w, h, f);
  }

  function drawInset(g: CanvasRenderingContext2D, w: number, h: number, f: DayFrame) {
    if (f.look !== "inset") return;
    // The untouched clip in a small rounded frame, lower left of what the screen shows.
    const box = insetBox(w, h, f.view);
    g.fillStyle = "#FFFFFF";
    roundedRect(g, box.x - box.border, box.y - box.border, box.w + box.border * 2, box.h + box.border * 2, box.radius + box.border);
    g.fill();
    g.save();
    roundedRect(g, box.x, box.y, box.w, box.h, box.radius);
    g.clip();
    g.drawImage(f.source, box.x, box.y, box.w, box.h);
    g.restore();
  }

  return { draw };
}
