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
