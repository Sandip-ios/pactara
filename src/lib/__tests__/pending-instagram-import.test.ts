import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearPendingInstagramImport, getPendingInstagramImport, keepPendingAfter, pendingImportLanding, setPendingInstagramImport } from "../pending-instagram-import";

describe("pending Instagram import handoff", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });

  it("keeps the shortcode through signup or login until it is cleared", () => {
    expect(getPendingInstagramImport()).toBeNull();
    setPendingInstagramImport("Dg_cYhMx55z");
    expect(getPendingInstagramImport()).toBe("Dg_cYhMx55z");
    clearPendingInstagramImport();
    expect(getPendingInstagramImport()).toBeNull();
  });

  it("never stores or returns something that is not a shortcode", () => {
    setPendingInstagramImport("https://evil.example/x y");
    expect(getPendingInstagramImport()).toBeNull();
    localStorage.setItem("pending-instagram-import", "<script>");
    expect(getPendingInstagramImport()).toBeNull();
  });

  it("survives storage being unavailable", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } });
    expect(() => setPendingInstagramImport("Dg_cYhMx55z")).not.toThrow();
    expect(getPendingInstagramImport()).toBeNull();
    expect(() => clearPendingInstagramImport()).not.toThrow();
  });

  it("retries only after an error, so nothing loops or stays stuck", () => {
    expect(keepPendingAfter("error")).toBe(true);
    for (const done of ["saved", "exists", "missing", "unclear"] as const) expect(keepPendingAfter(done)).toBe(false);
  });

  it("lands new-version members on the right profile tab with Undo", () => {
    expect(pendingImportLanding("new", "meal")).toEqual({ toast: "Meal saved from Instagram", to: "/profile", tab: "meals", undo: true });
    expect(pendingImportLanding("new", "workout")).toEqual({ toast: "Workout saved from Instagram", to: "/profile", tab: "workouts", undo: true });
    expect(pendingImportLanding("new", "meal", 5)).toEqual({ toast: "5 meals saved from Instagram", to: "/profile", tab: "meals", undo: true });
  });

  it("still saves for classic members: a workout opens My workouts, a meal stays put", () => {
    expect(pendingImportLanding("new", "workout", 2)).toEqual({ toast: "2 workouts saved from Instagram", to: "/profile", tab: "workouts", undo: true });
    expect(pendingImportLanding("classic", "workout", 2)).toEqual({ toast: "2 workouts saved from Instagram", to: "/workouts", undo: false });
    expect(pendingImportLanding("classic", "workout")).toEqual({ toast: "Workout saved from Instagram", to: "/workouts", undo: false });
    expect(pendingImportLanding("classic", "meal")).toEqual({ toast: "Meal saved from Instagram", to: null, undo: false });
  });
});
