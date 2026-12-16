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
};

export async function loadDayFont(): Promise<void> {
  try {
    await document.fonts.load(`100px ${DAY_FONT}`);
  } catch {
    /* the fallback face still draws */
  }
}

const FONT_STACK = `${DAY_FONT}, "Arial Narrow", Impact, sans-serif`;
const WORD_WIDTH = 0.77;
const WORD_CENTER = 0.22;
const STRETCH = 1.8;
const STACK_ROWS = 7;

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

/** The word on one line, fitted to `width`, stretched tall; `height` overrides the 1.8x stretch (Stack rows). */
function wordGlyph(word: string, color: string, width: number, pad: number, soft: number, height?: number): HTMLCanvasElement {
  const probe = makeCanvas(1, 1).getContext("2d");
  if (!probe) return makeCanvas(1, 1);
  probe.font = `200px ${FONT_STACK}`;
  const m = probe.measureText(word);
  const inkWidth = (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) || m.width || 1;
  const size = (200 * width) / inkWidth;
  const k = size / 200;
  const ascent = (m.actualBoundingBoxAscent || 140) * k;
  const descent = (m.actualBoundingBoxDescent || 0) * k;
  const textHeight = ascent + descent || size;
  const stretch = height ? height / textHeight : STRETCH;
  const c = makeCanvas(width + pad * 2, textHeight * stretch + pad * 2);
  const g = c.getContext("2d");
  if (!g) return c;
  g.font = `${size}px ${FONT_STACK}`;
  g.textBaseline = "alphabetic";
  g.fillStyle = color;
  g.shadowColor = color;
  g.shadowBlur = soft;
  g.translate(pad + m.actualBoundingBoxLeft * k, pad);
  g.scale(1, stretch);
  g.fillText(word, 0, ascent);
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

function wordLayer(look: DayLook, word: string, color: string, w: number, h: number): HTMLCanvasElement {
  const layer = makeCanvas(w, h);
  const g = layer.getContext("2d");
  const text = word.trim();
  if (!g || !text) return layer;
  const soft = Math.max(0.5, (0.8 * w) / 390);
  const width = w * WORD_WIDTH;
  if (look === "stack") {
    const row = h / STACK_ROWS;
    const stroke = Math.max(1, w * 0.004);
    const pad = Math.ceil(stroke + soft * 2 + 2);
    const glyph = wordGlyph(text, color, width, pad, soft, row * 0.78);
    const outline = outlineOf(glyph, stroke);
    for (let i = 0; i < STACK_ROWS; i++) {
      const solid = i === 2;
      g.globalAlpha = solid ? 1 : 0.75;
      g.drawImage(solid ? glyph : outline, (w - glyph.width) / 2, row * (i + 0.5) - glyph.height / 2);
    }
    g.globalAlpha = 1;
  } else {
    const stroke = Math.max(1.5, w * 0.01);
    const pad = Math.ceil(stroke + soft * 2 + 2);
    const glyph = wordGlyph(text, color, width, pad, soft);
    g.drawImage(look === "outline" ? outlineOf(glyph, stroke) : glyph, (w - glyph.width) / 2, h * WORD_CENTER - glyph.height / 2);
  }
  // Very light grain, only where the word is.
  const pattern = g.createPattern(grainTile(), "repeat");
  if (pattern) {
    g.globalCompositeOperation = "source-atop";
    g.globalAlpha = 0.22;
    g.fillStyle = pattern;
    g.fillRect(0, 0, w, h);
  }
  return layer;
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

  function layerFor(f: DayFrame, w: number, h: number): HTMLCanvasElement {
    const fontReady = typeof document !== "undefined" && document.fonts?.check?.(`100px ${DAY_FONT}`) ? 1 : 0;
    const key = `${f.look}|${f.word}|${f.color}|${w}|${h}|${fontReady}`;
    let layer = words.get(key);
    if (!layer) {
      if (words.size > 8) words.clear();
      layer = wordLayer(f.look, f.word, f.color, w, h);
      words.set(key, layer);
    }
    return layer;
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
    if (f.look === "inset") {
      // The untouched clip in a small rounded frame, lower left (sizes drawn for a 1080px wide frame),
      // far enough in that a tall phone cropping the sides still shows all of it.
      const s = w / 1080;
      const iw = w * 0.23;
      const ih = (iw * h) / w;
      const x = w * 0.13;
      const y = h * 0.64;
      const border = 6 * s;
      const radius = 28 * s;
      g.fillStyle = "#FFFFFF";
      roundedRect(g, x - border, y - border, iw + border * 2, ih + border * 2, radius + border);
      g.fill();
      g.save();
      roundedRect(g, x, y, iw, ih, radius);
      g.clip();
      g.drawImage(f.source, x, y, iw, ih);
      g.restore();
    }
  }

  return { draw };
}
