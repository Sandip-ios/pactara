/** Double-tap to cheer (new version): pure rules, shared by every media wrapper. */

/** Two taps count as one double-tap when they land within this many ms. */
export const DOUBLE_TAP_MS = 250;
/** ...and within this many px of each other, so a tap after a swipe never pairs up. */
export const DOUBLE_TAP_SLOP = 32;

export type Tap = { at: number; x: number; y: number };

/**
 * Feed one tap in. `double` says this tap completes a double-tap; `pending` is the tap to
 * remember for the next call (null right after a double-tap, so a third tap starts over).
 */
export function nextTap(prev: Tap | null, tap: Tap): { double: boolean; pending: Tap | null } {
  const dt = prev ? tap.at - prev.at : Infinity;
  const near = !!prev && Math.hypot(tap.x - prev.x, tap.y - prev.y) <= DOUBLE_TAP_SLOP;
  if (near && dt >= 0 && dt <= DOUBLE_TAP_MS) return { double: true, pending: null };
  return { double: false, pending: tap };
}

/**
 * What a double-tap does. It only ever adds a cheer: already cheered replays the big flame
 * and leaves the cheer alone. With no cheer action (button not offered) nothing shows.
 */
export function doubleTapCheer(cheered: boolean, canCheer: boolean): { flame: boolean; cheer: boolean } {
  if (!canCheer) return { flame: false, cheer: false };
  return { flame: true, cheer: !cheered };
}
