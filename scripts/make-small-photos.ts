/**
 * Small versions of the recipe photos for the Discover wall, plus each dish's glow color.
 *
 *   bun scripts/make-small-photos.ts
 *
 * Run it after adding or changing a photo in public/meal-photos (a test fails until you do).
 * It needs the `cwebp` and `dwebp` commands (the "webp" package: `brew install webp`).
 * Nothing here runs in the app's build, so the build needs no image tool: the small files are
 * saved in the project and the build only gives them their one-year address under /assets/
 * (scripts/photo-addresses.ts). The 720px originals are never touched.
 *
 *   public/meal-photos-s/<slug>.webp   260px, small tiles
 *   public/meal-photos-m/<slug>.webp   520px, big tiles and the swiper
 *   src/lib/explore/recipe-colors.json the glow color behind each dish (server only)
 *   public/plan-photos-s/<name>.webp   the plan photos Discover uses (public/plan-setup), 260px on the short side
 *   public/plan-photos-m/<name>.webp   the same at 520px, big tiles and the swiper
 *   public/diet-photos-s/<name>.webp   the diet photos the welcome page uses (public/plan-setup), 400px
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { PLAN_PHOTO_NAMES } from "../src/lib/explore/explore-plans";
import { WELCOME_DIET_PHOTOS } from "../src/lib/welcome-photos";

const root = process.cwd();
const source = join(root, "public", "meal-photos");
export const SMALL_PHOTO_SIZES = [
  { folder: "meal-photos-s", px: 260, quality: 70 },
  { folder: "meal-photos-m", px: 520, quality: 72 },
] as const;

function hsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function rgb(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, "0")).join("");
}

/** The dish's own color: the middle of the plate, a little stronger, at one even brightness so every glow reads the same on the slate. */
function glowColor(file: string): string {
  const ppm = execFileSync("dwebp", [file, "-ppm", "-quiet", "-o", "-"], {
    maxBuffer: 64 * 1024 * 1024,
  });
  const header = ppm
    .subarray(0, 32)
    .toString("latin1")
    .match(/^P6\s+(\d+)\s+(\d+)\s+(\d+)\s/);
  if (!header) throw new Error(`Could not read ${file}`);
  const w = Number(header[1]),
    h = Number(header[2]);
  const data = ppm.subarray(header[0].length);
  let r = 0,
    g = 0,
    b = 0,
    weight = 0;
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2) {
      const dx = x / w - 0.5,
        dy = y / h - 0.5;
      if (dx * dx + dy * dy > 0.3 * 0.3) continue;
      const i = (y * w + x) * 3;
      const [, s] = hsl(data[i]!, data[i + 1]!, data[i + 2]!);
      const k = 0.2 + s; // colorful food counts more than a white plate
      r += data[i]! * k;
      g += data[i + 1]! * k;
      b += data[i + 2]! * k;
      weight += k;
    }
  const [hue, sat] = hsl(r / weight, g / weight, b / weight);
  return rgb(hue, Math.min(0.75, Math.max(0.4, sat * 1.5)), 0.56);
}

const photos = readdirSync(source)
  .filter((f) => f.endsWith(".webp"))
  .sort();
let made = 0;
for (const size of SMALL_PHOTO_SIZES) {
  const dir = join(root, "public", size.folder);
  mkdirSync(dir, { recursive: true });
  for (const name of photos) {
    const from = join(source, name),
      to = join(dir, name);
    if (existsSync(to) && statSync(to).mtimeMs >= statSync(from).mtimeMs) continue;
    execFileSync("cwebp", [
      "-quiet",
      "-resize",
      String(size.px),
      String(size.px),
      "-q",
      String(size.quality),
      "-m",
      "6",
      from,
      "-o",
      to,
    ]);
    made += 1;
  }
  for (const name of readdirSync(dir)) if (!photos.includes(name)) rmSync(join(dir, name));
}
const colors: Record<string, string> = {};
for (const name of photos)
  colors[name.replace(/\.webp$/, "")] = glowColor(join(root, "public", "meal-photos-s", name));
writeFileSync(
  join(root, "src", "lib", "explore", "recipe-colors.json"),
  `${JSON.stringify(colors)}\n`,
);

/** Plan photos keep their shape (they are cropped on screen around their focus point): the short side gets the size. */
export const SMALL_PLAN_SIZES = [
  { folder: "plan-photos-s", px: 260, quality: 70 },
  { folder: "plan-photos-m", px: 520, quality: 74 },
] as const;
function photoSize(file: string): [number, number] {
  const ppm = execFileSync("dwebp", [file, "-ppm", "-quiet", "-o", "-"], {
    maxBuffer: 64 * 1024 * 1024,
  });
  const header = ppm
    .subarray(0, 32)
    .toString("latin1")
    .match(/^P6\s+(\d+)\s+(\d+)\s/);
  if (!header) throw new Error(`Could not read ${file}`);
  return [Number(header[1]), Number(header[2])];
}
let plans = 0;
for (const size of SMALL_PLAN_SIZES) {
  const dir = join(root, "public", size.folder);
  mkdirSync(dir, { recursive: true });
  const wanted = PLAN_PHOTO_NAMES.map((n) => `${n}.webp`);
  for (const name of wanted) {
    const from = join(root, "public", "plan-setup", name),
      to = join(dir, name);
    if (existsSync(to) && statSync(to).mtimeMs >= statSync(from).mtimeMs) continue;
    const [w, h] = photoSize(from);
    const px = Math.min(size.px, w, h);
    execFileSync("cwebp", [
      "-quiet",
      "-resize",
      w <= h ? String(px) : "0",
      w <= h ? "0" : String(px),
      "-q",
      String(size.quality),
      "-m",
      "6",
      from,
      "-o",
      to,
    ]);
    plans += 1;
  }
  for (const name of readdirSync(dir)) if (!wanted.includes(name)) rmSync(join(dir, name));
}
/** The welcome page's diet photos (square). */
const dietDir = join(root, "public", "diet-photos-s");
mkdirSync(dietDir, { recursive: true });
for (const name of WELCOME_DIET_PHOTOS) {
  const from = join(root, "public", "plan-setup", `${name}.webp`),
    to = join(dietDir, `${name}.webp`);
  if (existsSync(to) && statSync(to).mtimeMs >= statSync(from).mtimeMs) continue;
  execFileSync("cwebp", ["-quiet", "-resize", "400", "400", "-q", "72", "-m", "6", from, "-o", to]);
}
console.log(`${PLAN_PHOTO_NAMES.length} plan photos, ${plans} small files written.`);
console.log(
  `${photos.length} photos, ${made} small files written, ${Object.keys(colors).length} colors.`,
);
