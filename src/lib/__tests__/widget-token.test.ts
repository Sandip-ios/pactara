import { describe, expect, it } from "vitest";
import { bearerWidgetToken, hashWidgetToken, newWidgetToken, shouldTouchToken } from "../widget-token";
import { markWidgetPromptDue, markWidgetPromptSeen, shouldShowWidgetPrompt, widgetPromptState } from "../widget-prompt";
import { runningSnapshot } from "../widget-running";
import type { ActiveWorkout } from "../active-workout";

describe("widget tokens", () => {
  it("are random, prefixed and accepted only as a Bearer header", () => {
    const a = newWidgetToken();
    expect(a).toMatch(/^pwt_[A-Za-z0-9_-]{43}$/);
    expect(newWidgetToken()).not.toBe(a);
    expect(bearerWidgetToken(`Bearer ${a}`)).toBe(a);
    expect(bearerWidgetToken(a)).toBeNull();
    expect(bearerWidgetToken("Bearer eyJhbGciOi.supabase.jwt")).toBeNull();
    expect(bearerWidgetToken(null)).toBeNull();
  });
  it("hash the same token the same way and never store it raw", async () => {
    const t = newWidgetToken();
    const h = await hashWidgetToken(t);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(await hashWidgetToken(t));
    expect(h).not.toContain(t);
  });
  it("touch last_used_at at most every 10 minutes", () => {
    const now = new Date("2026-11-30T12:00:00Z");
    expect(shouldTouchToken(null, now)).toBe(true);
    expect(shouldTouchToken("2026-11-30T11:55:00Z", now)).toBe(false);
    expect(shouldTouchToken("2026-11-30T11:50:00Z", now)).toBe(true);
  });
});

describe("add-widget prompt", () => {
  it("shows once, only when due and only in builds with the widget", () => {
    expect(shouldShowWidgetPrompt({ due: true, seen: false, supported: true })).toBe(true);
    expect(shouldShowWidgetPrompt({ due: true, seen: false, supported: false })).toBe(false);
    expect(shouldShowWidgetPrompt({ due: false, seen: false, supported: true })).toBe(false);
    expect(shouldShowWidgetPrompt({ due: true, seen: true, supported: true })).toBe(false);
  });
  it("is remembered per account", () => {
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    markWidgetPromptDue();
    expect(widgetPromptState("a")).toEqual({ due: true, seen: false });
    markWidgetPromptSeen("a");
    expect(widgetPromptState("a").seen).toBe(true);
    expect(widgetPromptState("b").seen).toBe(false);
  });
});

describe("running workout snapshot", () => {
  const ex = (key: string, name: string, done: boolean[]) => ({ key, name, sets: done.map((d) => ({ done: d })) });
  const w = (over: Partial<ActiveWorkout>) => ({ startedAt: 1, title: "Legs", focusKey: null, exercises: [ex("a", "Squat", [true]), ex("b", "Romanian Deadlift", [true, false]), ex("c", "Lunge", [false])], ...over }) as unknown as ActiveWorkout;
  it("uses the focused exercise, else the first unfinished one", () => {
    expect(runningSnapshot(w({}))).toEqual({ startedAt: 1, title: "Legs", exerciseIndex: 2, exerciseCount: 3, exerciseName: "Romanian Deadlift" });
    expect(runningSnapshot(w({ focusKey: "c" })).exerciseIndex).toBe(3);
    expect(runningSnapshot(w({ exercises: [] }))).toMatchObject({ exerciseIndex: 0, exerciseCount: 0, exerciseName: null });
  });
});
