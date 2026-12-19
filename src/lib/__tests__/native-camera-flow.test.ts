import { afterEach, describe, expect, it, vi } from "vitest";
import { CREAM, DAY_LOOKS } from "@/lib/day-filter";
import { rowOffset } from "@/lib/day-filter-ui";
import {
  CAMERA_ROW_BIG, CAMERA_SECONDS, NATIVE_CAMERA_MIN_VERSION,
  afterRecordingRoute, cameraChoice, cameraPill, cameraRowSize, cameraRowTop, clampFilter, composeBackRoute, filterPayload, isNativeClip,
  markNativeClip, nativeCameraVersionOk, previewRequest, probeNativeCamera, recordingOver, recordingShare, secondsLeft, startFailure, swipeFilter,
} from "@/lib/native-camera-flow";

const at = (key: string) => DAY_LOOKS.findIndex((l) => l.key === key);

describe("which camera the check-in uses", () => {
  it("keeps the web camera in classic, even in a build with the native camera", () => {
    expect(cameraChoice({ version: "classic", possible: true, available: true })).toBe("web");
    expect(cameraChoice({ version: "classic", possible: true, available: null })).toBe("web");
  });
  it("keeps the web camera on the web, Android and older iPhone builds without waiting", () => {
    expect(cameraChoice({ version: "new", possible: false, available: null })).toBe("web");
  });
  it("waits for the phone's answer, then uses the native camera only when it says yes", () => {
    expect(cameraChoice({ version: "new", possible: true, available: null })).toBe("checking");
    expect(cameraChoice({ version: "new", possible: true, available: true })).toBe("native");
    expect(cameraChoice({ version: "new", possible: true, available: false })).toBe("web");
  });
});

describe("the minimum native camera app version", () => {
  it("rejects 1.6 and allows 1.6.1 or newer, comparing dotted numbers in order", () => {
    expect(nativeCameraVersionOk("1.6")).toBe(false);
    expect(nativeCameraVersionOk("1.6.0")).toBe(false);
    expect(nativeCameraVersionOk(NATIVE_CAMERA_MIN_VERSION)).toBe(true);
    expect(nativeCameraVersionOk("1.6.2")).toBe(true);
    expect(nativeCameraVersionOk("1.7")).toBe(true);
    expect(nativeCameraVersionOk("2.0")).toBe(true);
    expect(nativeCameraVersionOk("1.10")).toBe(true);
  });
  it("rejects missing, empty and malformed versions", () => {
    for (const version of [null, undefined, "", " ", "junk", "1.6.x", "1.6-beta", "1..6", ".1.6.1", "1.6.1."]) {
      expect(nativeCameraVersionOk(version)).toBe(false);
    }
  });
});

describe("asking the phone", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("does not ask at all where the plugin is missing", async () => {
    const isAvailable = vi.fn(async () => ({ available: true }));
    expect(await probeNativeCamera({ possible: () => false, isAvailable })).toBe(false);
    expect(isAvailable).not.toHaveBeenCalled();
  });
  it("is available only when the phone says so", async () => {
    expect(await probeNativeCamera({ possible: () => true, isAvailable: async () => ({ available: true }) })).toBe(true);
    expect(await probeNativeCamera({ possible: () => true, isAvailable: async () => ({ available: false }) })).toBe(false);
  });
  it("treats an error (an older build without the method) as unavailable", async () => {
    expect(await probeNativeCamera({ possible: () => true, isAvailable: async () => { throw new Error("not implemented"); } })).toBe(false);
    expect(await probeNativeCamera({ possible: () => { throw new Error("no bridge"); }, isAvailable: async () => ({ available: true }) })).toBe(false);
  });
  it("gives up on a phone that never answers", async () => {
    vi.useFakeTimers();
    const answer = probeNativeCamera({ possible: () => true, isAvailable: () => new Promise(() => undefined), timeoutMs: 1500 });
    await vi.advanceTimersByTimeAsync(1500);
    expect(await answer).toBe(false);
  });
  it("stays on the native screen when the camera is refused, and falls back to the web camera for anything else", () => {
    expect(startFailure("denied")).toBe("denied");
    expect(startFailure("unavailable")).toBe("fallback");
    expect(startFailure(null)).toBe("fallback");
    expect(startFailure(undefined)).toBe("fallback");
  });
});

describe("where a finished clip goes", () => {
  it("sends a native clip straight to the post screen", () => {
    expect(afterRecordingRoute("native", "new")).toBe("/check-in/notes");
  });
  it("keeps the review step for the web camera in the new version", () => {
    expect(afterRecordingRoute("web", "new")).toBe("/check-in/review");
  });
  it("keeps classic going straight to its post screen", () => {
    expect(afterRecordingRoute("web", "classic")).toBe("/check-in/notes");
    expect(afterRecordingRoute("native", "classic")).toBe("/check-in/notes");
  });
  it("goes back to the camera from a native clip and to the review step from a web clip", () => {
    const native = new Blob(["n"], { type: "video/mp4" });
    const web = new Blob(["w"], { type: "video/mp4" });
    markNativeClip(native);
    expect(isNativeClip(native)).toBe(true);
    expect(composeBackRoute(native)).toBe("/check-in/camera");
    expect(composeBackRoute(web)).toBe("/check-in/review");
    expect(composeBackRoute(null)).toBe("/check-in/review");
    markNativeClip(null);
    expect(composeBackRoute(native)).toBe("/check-in/review");
  });
});

describe("the filter the camera is told to draw", () => {
  it("opens on None", () => {
    expect(filterPayload({ index: 0, word: "BACK DAY", color: "#A3241C", colorChosen: false }).look).toBe("none");
  });
  it("sends the look, the word and the color", () => {
    expect(filterPayload({ index: at("solid"), word: " BACK DAY ", color: "#A3241C", colorChosen: false })).toEqual({ look: "solid", word: "BACK DAY", color: "#A3241C" });
    expect(filterPayload({ index: at("stack"), word: "LEG DAY", color: "#FFFFFF", colorChosen: true })).toEqual({ look: "stack", word: "LEG DAY", color: "#FFFFFF" });
  });
  it("keeps Inset cream until a color is chosen", () => {
    expect(filterPayload({ index: at("inset"), word: "GYM DAY", color: "#A3241C", colorChosen: false }).color).toBe(CREAM);
    expect(filterPayload({ index: at("inset"), word: "GYM DAY", color: "#A3241C", colorChosen: true }).color).toBe("#A3241C");
  });
  it("asks for stills with the same Inset rule", () => {
    expect(previewRequest({ word: "GYM DAY", color: "#A3241C", colorChosen: false })).toEqual({ word: "GYM DAY", color: "#A3241C", insetColor: CREAM });
    expect(previewRequest({ word: "GYM DAY", color: "#A3241C", colorChosen: true }).insetColor).toBe("#A3241C");
  });
  it("stays inside the list of filters", () => {
    expect(clampFilter(-1)).toBe(0);
    expect(clampFilter(99)).toBe(DAY_LOOKS.length - 1);
    expect(clampFilter(2)).toBe(2);
  });
  it("moves one filter on a swipe past 30% of the width or a flick, and never past the ends", () => {
    expect(swipeFilter({ index: 0, dx: -200, width: 390, velocity: 0 })).toBe(1);
    expect(swipeFilter({ index: 1, dx: 200, width: 390, velocity: 0 })).toBe(0);
    expect(swipeFilter({ index: 1, dx: -40, width: 390, velocity: 0 })).toBe(1);
    expect(swipeFilter({ index: 1, dx: -40, width: 390, velocity: -0.9 })).toBe(2);
    expect(swipeFilter({ index: 0, dx: 200, width: 390, velocity: 0 })).toBe(0);
    expect(swipeFilter({ index: DAY_LOOKS.length - 1, dx: -200, width: 390, velocity: 0 })).toBe(DAY_LOOKS.length - 1);
  });
});

describe("the pill and the recording", () => {
  it("says 5-second check-in on None and shows the word on a filter", () => {
    expect(cameraPill({ look: "none", word: "BACK DAY", recording: false, elapsed: 0 })).toEqual({ kind: "plain", text: "5-second check-in" });
    expect(cameraPill({ look: "solid", word: "BACK DAY", recording: false, elapsed: 0 })).toEqual({ kind: "word", text: "BACK DAY" });
    expect(cameraPill({ look: "solid", word: "  ", recording: false, elapsed: 0 }).text).toBe("ADD A WORD");
  });
  it("counts down while recording, whatever the filter", () => {
    expect(cameraPill({ look: "solid", word: "BACK DAY", recording: true, elapsed: 0 }).text).toBe("Recording · 5 seconds left");
    expect(cameraPill({ look: "none", word: "", recording: true, elapsed: 2.4 }).text).toBe("Recording · 3 seconds left");
    expect(cameraPill({ look: "none", word: "", recording: true, elapsed: 4.2 }).text).toBe("Recording · 1 second left");
    expect(cameraPill({ look: "none", word: "", recording: true, elapsed: 5 }).text).toBe("Recording · 0 seconds left");
  });
  it("records for 5 seconds", () => {
    expect(CAMERA_SECONDS).toBe(5);
    expect(secondsLeft(0)).toBe(5);
    expect(secondsLeft(4.99)).toBe(1);
    expect(secondsLeft(9)).toBe(0);
    expect(recordingShare(2.5)).toBe(0.5);
    expect(recordingShare(7)).toBe(1);
  });
  it("collects the clip when the phone says it ended or the time is up", () => {
    expect(recordingOver({ elapsed: 3, finished: false })).toBe(false);
    expect(recordingOver({ elapsed: 5, finished: false })).toBe(true);
    expect(recordingOver({ elapsed: 4.9, finished: true })).toBe(true);
  });
});

describe("the camera's filter row", () => {
  it("makes the selected slot the 84px record button and the others 48px", () => {
    expect(CAMERA_ROW_BIG).toBe(84);
    expect([0, 1, -1, 3].map(cameraRowSize)).toEqual([84, 48, 48, 48]);
  });
  it("centers every circle on the record button's center", () => {
    for (const d of [0, 0.5, 1, 2, -3]) expect(cameraRowTop(d) + cameraRowSize(d) / 2).toBe(42);
  });
  it("puts the nearest circle 72px from the record button and the rest 58px apart", () => {
    expect([-2, -1, 0, 1, 2].map(rowOffset)).toEqual([-130, -72, 0, 72, 130]);
  });
});
