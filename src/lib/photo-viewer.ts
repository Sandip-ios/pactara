/** Rules for the expanded profile photo (new version). Pure, so they stay testable. */

/** Edge of the larger photo requested for the expanded view (the page avatar uses a small thumbnail). */
export const PROFILE_PHOTO_LARGE = 600;
/** Largest circle the expanded photo is drawn at; it also never exceeds 80% of the screen width. */
export const PHOTO_VIEWER_MAX = 300;
/** A downward drag this long closes the viewer on release. */
export const SWIPE_CLOSE_PX = 80;
/** Movement under this still counts as a tap. */
export const TAP_SLOP_PX = 10;
export const PHOTO_VIEWER_MS = 200;

/** Button label on the avatar: null = your own profile. */
export function viewPhotoLabel(firstName: string | null): string {
  const first = firstName?.trim();
  return first ? `View ${first}'s photo` : 'View your photo';
}

/** What releasing a finger does: a tap or a long swipe down closes, anything else snaps back. */
export function dragOutcome(dx: number, dy: number): 'close' | 'stay' {
  if (dy >= SWIPE_CLOSE_PX) return 'close';
  return Math.hypot(dx, dy) < TAP_SLOP_PX ? 'close' : 'stay';
}

/** How far the photo follows the finger: down only. */
export const dragOffset = (dy: number) => Math.max(0, dy);

/** Backdrop fades a little as the photo is pulled down, never below 40%. */
export const dragOpacity = (dy: number) => Math.max(0.4, 1 - dragOffset(dy) / 400);

type Box = { left: number; top: number; width: number; height: number };

/** Where the open animation starts: the page avatar's spot and size, relative to the centered circle. */
export function openFrom(avatar: Box | null, viewport: { width: number; height: number }) {
  const size = Math.min(PHOTO_VIEWER_MAX, viewport.width * 0.8);
  if (!avatar || avatar.width <= 0 || size <= 0) return { x: 0, y: 0, scale: 0.28, size };
  return {
    x: avatar.left + avatar.width / 2 - viewport.width / 2,
    y: avatar.top + avatar.height / 2 - viewport.height / 2,
    scale: avatar.width / size,
    size,
  };
}
