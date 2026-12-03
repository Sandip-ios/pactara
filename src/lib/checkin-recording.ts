export const NEW_CHECK_IN_TAIL_MS = 400;
export const RECORDER_START_FALLBACK_MS = 1000;

/** The auto-stop clock begins only when MediaRecorder starts (or its fallback fires). */
export function recordingAutoStopDelayMs(maxSeconds: number, tailMs: number): number {
  return maxSeconds * 1000 + tailMs;
}

/** Keep the visible countdown at its limit while the encoder tail finishes. */
export function recordingElapsedSeconds(startedAtMs: number, nowMs: number, maxSeconds: number): number {
  if (startedAtMs === 0) return 0;
  return Math.min(maxSeconds, Math.max(0, (nowMs - startedAtMs) / 1000));
}
