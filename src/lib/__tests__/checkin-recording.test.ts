import { describe, expect, it } from "vitest";
import {
  NEW_CHECK_IN_TAIL_MS,
  recordingAutoStopDelayMs,
  recordingElapsedSeconds,
} from "@/lib/checkin-recording";

describe("check-in recording timing", () => {
  it("adds the 400 ms encoder tail to the new five-second auto-stop", () => {
    expect(NEW_CHECK_IN_TAIL_MS).toBe(400);
    expect(recordingAutoStopDelayMs(5, NEW_CHECK_IN_TAIL_MS)).toBe(5400);
  });

  it("keeps the classic 60-second auto-stop without a tail", () => {
    expect(recordingAutoStopDelayMs(60, 0)).toBe(60_000);
  });

  it("does not advance elapsed time before the recorder start event", () => {
    expect(recordingElapsedSeconds(0, 10_000, 5)).toBe(0);
  });

  it("measures elapsed time from the actual recorder start", () => {
    expect(recordingElapsedSeconds(10_000, 14_500, 5)).toBe(4.5);
  });

  it("holds the countdown at its limit throughout the encoder tail", () => {
    expect(recordingElapsedSeconds(10_000, 15_400, 5)).toBe(5);
  });
});
