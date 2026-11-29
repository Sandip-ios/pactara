// Server-only PNG share cards (1200x630) drawn in pure JavaScript so they run
// on the Worker. Fonts and photos are fetched per request and kept per isolate.
import * as PImage from "pureimage";
import opentype from "opentype.js";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { convertIndexedToRgb, decode as decodePng, type DecodedPng } from "fast-png";

export const OG_W = 1200;
export const OG_H = 630;
type Ctx = ReturnType<PImage.Bitmap["getContext"]>;

const FONT_URL = (w: number) => `https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/latin-${w}-normal.ttf`;
const fontLoads = new Map<number, Promise<void>>();

function loadFont(weight: 500 | 600 | 800 | 900): Promise<void> {
  let p = fontLoads.get(weight);
  if (!p) {
    p = (async () => {
      const res = await fetch(FONT_URL(weight));
      if (!res.ok) throw new Error(`font ${weight} ${res.status}`);
      const reg = PImage.registerFont(`inter-${weight}.ttf`, `Inter${weight}`, weight);
      const font = opentype.parse(await res.arrayBuffer());
      Object.assign(reg, { font, loaded: true });
    })();
    p.catch(() => fontLoads.delete(weight));
    fontLoads.set(weight, p);
  }
  return p;
}

export async function loadFonts() {
  await Promise.all([loadFont(500), loadFont(600), loadFont(800), loadFont(900)]);
}

/** Fetch a JPEG or PNG and decode it; null on any failure. */
export async function loadImage(url: string | null | undefined, context = 'image'): Promise<PImage.Bitmap | null> {
  const fallback = (reason: string, details: Record<string, unknown> = {}) => {
    // Never log signed URLs or their tokens.
    console.warn(`[og/${context}] image fallback: ${reason}`, details);
    return null;
  };
  if (!url) return fallback('no resolved image URL');
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { Accept: 'image/png, image/jpeg' } });
    if (!res.ok) return fallback('fetch failed', { status: res.status });
    const contentType = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (contentType !== 'image/png' && contentType !== 'image/jpeg') return fallback('unsupported content type', { contentType });
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > MAX_OG_IMAGE_BYTES) return fallback('image too large to decode', { contentType, bytes: bytes.length });
    const result = decodeImageDetailed(bytes);
    if (!result.image) return fallback('unsupported format or decoder failure', { contentType, bytes: bytes.length, reason: result.reason });
    return result.image;
  } catch (error) {
    return fallback(error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError') ? 'fetch timed out after 15 seconds' : 'fetch exception', { error: error instanceof Error ? error.name : 'unknown' });
  }
}

/** Transformed OG images are ~400px; anything bigger means the transform was skipped. */
const MAX_OG_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_OG_PIXELS = 1200 * 1200;

/** Decode JPEG or PNG bytes (alpha kept); null when the bytes are neither. */
export function decodeImage(buf: Uint8Array): PImage.Bitmap | null {
  return decodeImageDetailed(buf).image;
}

/**
 * Pure-JS decoders only (jpeg-js, fast-png): pngjs's inflate fails inside the
 * Worker runtime. PNG of any bit depth, palette or alpha becomes 8-bit RGBA.
 */
export function decodeImageDetailed(buf: Uint8Array): { image: PImage.Bitmap | null; reason?: string } {
  try {
    let w: number, h: number, data: Uint8Array;
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      const img = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 64, maxResolutionInMP: 2 });
      ({ width: w, height: h } = img); data = img.data;
    } else if (buf[0] === 0x89 && buf[1] === 0x50) {
      const png = decodePng(buf);
      if (png.width * png.height > MAX_OG_PIXELS) return { image: null, reason: `png too large ${png.width}x${png.height}` };
      ({ width: w, height: h } = png);
      data = pngToRgba(png);
    } else return { image: null, reason: 'not png or jpeg bytes' };
    const bmp = PImage.make(w, h);
    bmp.data.set(data);
    return { image: bmp };
  } catch (error) {
    return { image: null, reason: error instanceof Error ? error.message.slice(0, 160) : 'unknown' };
  }
}

function pngToRgba(png: DecodedPng): Uint8Array {
  const n = png.width * png.height;
  if (png.palette) {
    const rgb = convertIndexedToRgb(png);
    const ch = png.palette[0]?.length === 4 ? 4 : 3;
    const out = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      out[i * 4] = rgb[i * ch]!; out[i * 4 + 1] = rgb[i * ch + 1]!; out[i * 4 + 2] = rgb[i * ch + 2]!;
      out[i * 4 + 3] = ch === 4 ? rgb[i * ch + 3]! : 255;
    }
    return out;
  }
  const ch = png.channels, src = png.data, shift = png.depth === 16 ? 8 : 0;
  const scale = png.depth < 8 ? 255 / ((1 << png.depth) - 1) : 1;
  const v = (i: number) => (shift ? src[i]! >> shift : Math.round(src[i]! * scale));
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const s = i * ch, o = i * 4;
    if (ch >= 3) { out[o] = v(s); out[o + 1] = v(s + 1); out[o + 2] = v(s + 2); out[o + 3] = ch === 4 ? v(s + 3) : 255; }
    else { const g = v(s); out[o] = g; out[o + 1] = g; out[o + 2] = g; out[o + 3] = ch === 2 ? v(s + 1) : 255; }
  }
  return out;
}

export function setFont(ctx: Ctx, weight: 500 | 600 | 800 | 900, size: number) {
  ctx.font = `${size}px Inter${weight}`;
}

/** Cut text with an ellipsis so it fits maxWidth. */
export function fitText(ctx: Ctx, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s.trimEnd()}…`).width > maxWidth) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

/** Draw img covering the box (object-fit: cover), clipped to the box or a circle. */
export function drawCover(ctx: Ctx, img: PImage.Bitmap, x: number, y: number, w: number, h: number, circle = false) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale, sh = h / scale;
  const sx = (img.width - sw) / 2, sy = (img.height - sh) / 2;
  ctx.save();
  ctx.beginPath();
  if (circle) ctx.arc(x + w / 2, y + h / 2, w / 2, 0, Math.PI * 2);
  else ctx.rect(x, y, w, h);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

/** "Pactara" wordmark, right-aligned at (right, baseline), P in lilac. */
export function drawWordmark(ctx: Ctx, right: number, baseline: number, size = 64) {
  setFont(ctx, 900, size);
  const rest = ctx.measureText("actara").width;
  const p = ctx.measureText("P").width;
  ctx.fillStyle = "#C4B5FD";
  ctx.fillText("P", right - rest - p, baseline);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText("actara", right - rest, baseline);
}

export function newCard() {
  const bmp = PImage.make(OG_W, OG_H);
  return { bmp, ctx: bmp.getContext("2d") };
}

/** Purple 150deg gradient background (#4C1D95 to #7C3AED), as in the mockup. */
export function fillPurple(ctx: Ctx) {
  const a = (150 * Math.PI) / 180;
  const vx = Math.sin(a), vy = -Math.cos(a);
  const half = (Math.abs(OG_W * vx) + Math.abs(OG_H * vy)) / 2;
  const g = ctx.createLinearGradient(OG_W / 2 - vx * half, OG_H / 2 - vy * half, OG_W / 2 + vx * half, OG_H / 2 + vy * half);
  g.addColorStop(0, "#4C1D95");
  g.addColorStop(1, "#7C3AED");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, OG_W, OG_H);
}

/** RGBA bitmap to an opaque PNG. */
export function toPng(bmp: PImage.Bitmap): Uint8Array {
  const png = new PNG({ width: bmp.width, height: bmp.height, colorType: 2, inputHasAlpha: true });
  png.data = Buffer.from(bmp.data);
  return new Uint8Array(PNG.sync.write(png, { colorType: 2, inputHasAlpha: true }));
}

export const OG_HEADERS = {
  "Content-Type": "image/png",
  "Cache-Control": "public, max-age=300, s-maxage=3600",
};

/** Plain Pactara card: no name, no photo. */
export async function genericCard(): Promise<Uint8Array> {
  await loadFonts();
  const { bmp, ctx } = newCard();
  fillPurple(ctx);
  setFont(ctx, 900, 150);
  const rest = ctx.measureText("actara").width, p = ctx.measureText("P").width;
  const x = (OG_W - rest - p) / 2;
  ctx.fillStyle = "#C4B5FD"; ctx.fillText("P", x, 360);
  ctx.fillStyle = "#FFFFFF"; ctx.fillText("actara", x + p, 360);
  return toPng(bmp);
}
