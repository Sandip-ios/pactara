export const DAILY_WORKOUT_COVER_FALLBACK = "#D8F1FD";

export type CoverPixel = readonly [red: number, green: number, blue: number, alpha: number];

/** Picks the first opaque, non-black edge sample; transparent or unusable samples keep the light-blue fallback. */
export function pickDailyWorkoutCoverColor(pixels: readonly CoverPixel[]): string {
  for (const [r, g, b, a] of pixels) {
    if (a < 250 || (r === 0 && g === 0 && b === 0)) continue;
    return `rgb(${r}, ${g}, ${b})`;
  }
  return DAILY_WORKOUT_COVER_FALLBACK;
}

/** Reads the edge pixels of a loaded image (browser only); null when it can't be sampled. */
export function sampleCoverColor(img: HTMLImageElement): string | null {
  if (!img.complete || !img.naturalWidth || !img.naturalHeight) return null;
  try {
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    const points = [
      [Math.min(2, width - 1), Math.min(2, height - 1)],
      [Math.max(0, width - 3), Math.min(2, height - 1)],
      [Math.min(2, width - 1), Math.floor(height / 2)],
      [Math.max(0, width - 3), Math.floor(height / 2)],
    ] as const;
    const canvas = document.createElement("canvas");
    canvas.width = points.length;
    canvas.height = 1;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    points.forEach(([x, y], i) => ctx.drawImage(img, x, y, 1, 1, i, 0, 1, 1));
    const data = ctx.getImageData(0, 0, points.length, 1).data;
    const pixels = points.map((_, i) => [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!, data[i * 4 + 3]!] as CoverPixel);
    return pickDailyWorkoutCoverColor(pixels);
  } catch {
    return null;
  }
}
