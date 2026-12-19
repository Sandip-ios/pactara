/**
 * Motion for the cheer flames (new version). Only `transform` and `opacity` are animated, with the
 * same transform functions in every keyframe, so WebKit can run them off the main thread.
 */

const pose = (y: number, scale: number, deg: number) => `translate3d(0, ${y}px, 0) scale(${scale}) rotate(${deg}deg)`;

/** Big double-tap flame: spring in (~320ms), hold (~430ms), rise 40px + grow + fade (~350ms). */
export const BIG_FLAME_MS = 1100;
export const BIG_FLAME_REDUCED_MS = 600;
/** Resting pose of the hidden flame, equal to the first keyframe so the start never jumps. */
export const BIG_FLAME_REST = pose(0, 0.01, -8);

export function bigFlameKeyframes(reducedMotion: boolean): Keyframe[] {
  if (reducedMotion) {
    const still = pose(0, 1, 0);
    return [
      { offset: 0, opacity: 0, transform: still },
      { offset: 0.3, opacity: 1, transform: still },
      { offset: 0.7, opacity: 1, transform: still },
      { offset: 1, opacity: 0, transform: still },
    ];
  }
  return [
    { offset: 0, opacity: 0, transform: BIG_FLAME_REST, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" },
    { offset: 0.18, opacity: 1, transform: pose(0, 1.14, -3), easing: "ease-in-out" },
    { offset: 0.29, opacity: 1, transform: pose(0, 1, 0), easing: "linear" },
    { offset: 0.68, opacity: 1, transform: pose(0, 1, 0), easing: "ease-in" },
    { offset: 1, opacity: 0, transform: pose(-40, 1.15, 0) },
  ];
}

/** Row flame pop: 1 → 1.4 → 1. */
export const CHEER_POP_MS = 450;
export function cheerPopKeyframes(): Keyframe[] {
  return [
    { offset: 0, transform: "translateZ(0) scale(1)", easing: "ease-out" },
    { offset: 1 / 3, transform: "translateZ(0) scale(1.4)", easing: "ease-in-out" },
    { offset: 1, transform: "translateZ(0) scale(1)" },
  ];
}

/** Row dot burst: each dot flies out from 8px to 26px along its angle and fades at the end. */
export const CHEER_DOT_MS = 500;
export const CHEER_DOT_EASING = "ease-out";
export const cheerDotPose = (deg: number, distance = 8) => `rotate(${deg}deg) translate3d(0, ${-distance}px, 0)`;
export function cheerDotKeyframes(deg: number): Keyframe[] {
  // The whole burst eases out; 0.78 of the way is where 60% of the time has passed.
  const hold = 0.78;
  return [
    { offset: 0, opacity: 1, transform: cheerDotPose(deg, 8) },
    { offset: hold, opacity: 1, transform: cheerDotPose(deg, 8 + 18 * hold) },
    { offset: 1, opacity: 0, transform: cheerDotPose(deg, 26) },
  ];
}

/**
 * Runs `work` once the frame that starts an animation has been handed to the screen, so the
 * state update, server call and haptic never share a frame with the animation's start.
 */
export function afterNextPaint(work: () => void) {
  let done = false;
  const run = () => { if (done) return; done = true; work(); };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => setTimeout(run, 0));
  // Hidden tabs never get a frame: do not lose the cheer.
  setTimeout(run, 120);
}
