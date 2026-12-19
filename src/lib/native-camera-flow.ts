/**
 * The check-in camera's choice between the native iPhone camera and the web camera (new version only),
 * where a finished clip goes next, and the filter state the native camera is driven with. Pure.
 */
import type { AppVersion } from "@/lib/app-version";
import { DAY_LOOKS, lookAt, lookColor, swipeTarget, type DayLook } from "@/lib/day-filter";
import { ROW_SMALL, rowFocus } from "@/lib/day-filter-ui";

// ---------- Which camera ----------

export type CameraPath = "native" | "web";
export type CameraChoice = CameraPath | "checking";

/**
 * Classic always keeps the web camera. The new version uses the native camera only in an iPhone build
 * that ships it (`possible`) and once the phone said it is available; until it answers the screen waits.
 */
export function cameraChoice(input: { version: AppVersion; possible: boolean; available: boolean | null }): CameraChoice {
  if (input.version !== "new" || !input.possible) return "web";
  if (input.available === null) return "checking";
  return input.available ? "native" : "web";
}

/** App Store 1.6's native camera preview lags; 1.6.1 fixes it natively, so older builds use the web camera. */
export const NATIVE_CAMERA_MIN_VERSION = "1.6.1";

/** Compares dotted numeric app versions; a missing or malformed version is too old. */
export function nativeCameraVersionOk(version: string | null | undefined): boolean {
  if (!version || !/^\d+(?:\.\d+)*$/.test(version.trim())) return false;
  const parts = version.trim().split(".").map(Number);
  const minimum = NATIVE_CAMERA_MIN_VERSION.split(".").map(Number);
  for (let index = 0; index < Math.max(parts.length, minimum.length); index += 1) {
    const part = parts[index] ?? 0;
    const required = minimum[index] ?? 0;
    if (!Number.isSafeInteger(part)) return false;
    if (part !== required) return part > required;
  }
  return true;
}

/** How long the phone gets to answer before the web camera is used instead. */
export const NATIVE_CAMERA_ANSWER_MS = 1500;

/** Asks the phone whether the native camera can be used. Any error, a missing plugin or no answer in time means no. */
export async function probeNativeCamera(deps: {
  possible: () => boolean;
  isAvailable: () => Promise<{ available: boolean }>;
  timeoutMs?: number;
}): Promise<boolean> {
  try {
    if (!deps.possible()) return false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<{ available: boolean }>((resolve) => {
      timer = setTimeout(() => resolve({ available: false }), deps.timeoutMs ?? NATIVE_CAMERA_ANSWER_MS);
    });
    try {
      const answer = await Promise.race([deps.isAvailable(), late]);
      return answer?.available === true;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

/** A refused camera stays on the native screen (with a way to Settings); any other start failure falls back to the web camera. */
export function startFailure(code: string | null | undefined): "denied" | "fallback" {
  return code === "denied" ? "denied" : "fallback";
}

// ---------- Where the clip goes ----------

/** The native camera bakes the filter in, so its clip skips the review step; the web camera keeps it. */
export function afterRecordingRoute(path: CameraPath, version: AppVersion): "/check-in/notes" | "/check-in/review" {
  if (version !== "new") return "/check-in/notes";
  return path === "native" ? "/check-in/notes" : "/check-in/review";
}

let nativeClip: Blob | null = null;

/** Remembers that this clip came from the native camera (already filtered). */
export function markNativeClip(blob: Blob | null) {
  nativeClip = blob;
}

export function isNativeClip(blob: Blob | null | undefined): boolean {
  return !!blob && blob === nativeClip;
}

/** Back from the post screen: a native clip returns to the camera, a web clip to its review step. */
export function composeBackRoute(blob: Blob | null | undefined): "/check-in/camera" | "/check-in/review" {
  return isNativeClip(blob) ? "/check-in/camera" : "/check-in/review";
}

// ---------- The filter ----------

export type CameraFilterState = { index: number; word: string; color: string; colorChosen: boolean };

/** What the native camera is told to draw: Inset keeps its cream word until a color is picked. */
export function filterPayload(state: CameraFilterState): { look: DayLook; word: string; color: string } {
  const look = lookAt(state.index);
  return { look, word: state.word.trim(), color: lookColor(look, state.color, state.colorChosen) };
}

/** What the row's stills are drawn with (one request covers every filter). */
export function previewRequest(state: Pick<CameraFilterState, "word" | "color" | "colorChosen">): { word: string; color: string; insetColor: string } {
  return { word: state.word.trim(), color: state.color, insetColor: lookColor("inset", state.color, state.colorChosen) };
}

export function clampFilter(index: number, count: number = DAY_LOOKS.length): number {
  return Math.min(Math.max(0, count - 1), Math.max(0, Math.round(index)));
}

/** A swipe across the camera moves one filter, by the same rule as the review step. */
export function swipeFilter(input: { index: number; dx: number; width: number; velocity: number; count?: number }): number {
  return swipeTarget({ index: input.index, count: input.count ?? DAY_LOOKS.length, dx: input.dx, width: input.width, velocity: input.velocity });
}

// ---------- Recording ----------

export const CAMERA_SECONDS = 5;
/** If the phone never reports the end, the clip is collected this long after it should have ended. */
export const CAMERA_FINISH_GRACE_MS = 2500;

export function secondsLeft(elapsed: number, maxSeconds: number = CAMERA_SECONDS): number {
  return Math.max(0, maxSeconds - Math.floor(Math.max(0, elapsed)));
}

export function recordingShare(elapsed: number, maxSeconds: number = CAMERA_SECONDS): number {
  return Math.min(1, Math.max(0, elapsed / maxSeconds));
}

/** The clip is collected when the phone says it ended or the time is up. */
export function recordingOver(event: { elapsed: number; finished?: boolean }, maxSeconds: number = CAMERA_SECONDS): boolean {
  return event.finished === true || event.elapsed >= maxSeconds;
}

export type CameraPill = { kind: "plain" | "word" | "recording"; text: string };

/** The pill at the top: the countdown while recording, the word when a filter is on, else the plain title. */
export function cameraPill(input: { look: DayLook; word: string; recording: boolean; elapsed: number; maxSeconds?: number }): CameraPill {
  if (input.recording) {
    const left = secondsLeft(input.elapsed, input.maxSeconds ?? CAMERA_SECONDS);
    return { kind: "recording", text: `Recording · ${left} ${left === 1 ? "second" : "seconds"} left` };
  }
  if (input.look === "none") return { kind: "plain", text: "5-second check-in" };
  return { kind: "word", text: input.word.trim() || "ADD A WORD" };
}

// ---------- The row ----------

/** The selected filter's slot is the record button. */
export const CAMERA_ROW_BIG = 84;

export function cameraRowSize(d: number): number {
  return ROW_SMALL + (CAMERA_ROW_BIG - ROW_SMALL) * rowFocus(d);
}

/** Space above a circle so every circle is centered on the record button's center. */
export function cameraRowTop(d: number): number {
  return (CAMERA_ROW_BIG - cameraRowSize(d)) / 2;
}
