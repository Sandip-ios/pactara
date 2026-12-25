import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { forgetLaunchHint, parseLaunchHint, readLaunchHint, rememberLaunchHint } from "../launch-hint";
import { clearDeviceLibrary, primeExerciseLibrary, readDeviceLibrary, saveDeviceLibrary } from "../exercise-library-device";
import type { LibraryExercise } from "../exercise-library";

function memory() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}
const squat = { id: "squat", name: "Squat" } as LibraryExercise;

describe("the device's memory of a member's version", () => {
  it("is kept per account and forgotten on request", () => {
    const s = memory();
    rememberLaunchHint("a", { version: "new", meals: true }, s);
    expect(readLaunchHint("a", s)).toEqual({ version: "new", meals: true });
    expect(readLaunchHint("b", s)).toBeNull();
    rememberLaunchHint("a", { version: "classic" }, s);
    expect(readLaunchHint("a", s)).toEqual({ version: "classic", meals: true });
    forgetLaunchHint("a", s);
    expect(readLaunchHint("a", s)).toBeNull();
  });
  it("ignores anything it does not recognise", () => {
    for (const raw of [null, "", "new", "{", '{"version":"beta"}', "[]"]) expect(parseLaunchHint(raw)).toBeNull();
  });
});

describe("the exercise catalog kept on the device", () => {
  const at = 1_800_000_000_000;
  it("is only read back for the account that saved it, and within 30 days", () => {
    const s = memory();
    saveDeviceLibrary("a", [squat], at, s);
    expect(readDeviceLibrary("a", at + 60_000, s)).toEqual({ at, items: [squat] });
    expect(readDeviceLibrary("b", at + 60_000, s)).toBeNull();
    expect(readDeviceLibrary("a", at + 31 * 86_400_000, s)).toBeNull();
    clearDeviceLibrary(s);
    expect(readDeviceLibrary("a", at + 60_000, s)).toBeNull();
  });
  it("never replaces a catalog the app already has, and carries its real age", () => {
    const qc = new QueryClient();
    qc.setQueryData(["exercise-library"], [squat], { updatedAt: 5 });
    expect(primeExerciseLibrary(qc, "a")).toBe(false);
    expect(qc.getQueryState(["exercise-library"])?.dataUpdatedAt).toBe(5);
  });
});
