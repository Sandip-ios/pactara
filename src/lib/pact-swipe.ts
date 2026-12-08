/** Release rules for the new pact control. Velocity is rightward px/ms. */
export function shouldCompletePactSwipe(distance: number, travel: number, velocity: number): boolean {
  if (!Number.isFinite(distance) || !Number.isFinite(travel) || !Number.isFinite(velocity) || travel <= 0) return false;
  const progress = Math.max(0, Math.min(1, distance / travel));
  return progress > 0.85 || (progress > 0.5 && velocity > 0.6);
}
