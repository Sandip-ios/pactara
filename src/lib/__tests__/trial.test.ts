import { describe, expect, it } from "vitest";
import { trialDaysLeft, trialOver, trialPercent, trialStart } from "../trial";

const DAY = 86_400_000;
const now = Date.parse("2026-12-28T12:00:00Z");
const ago = (days: number) => now - days * DAY;
const at = (days: number) => ({ app_opened_at: new Date(ago(days)).toISOString() });

describe("the 7 free days", () => {
  it("counts from the account for everyone who did not come from the quiz, exactly as before", () => {
    for (const d of [0, 0.5, 1, 6.99, 7, 7.01, 30, 400]) {
      const start = trialStart(ago(d), null, now);
      expect(start).toBe(ago(d));
      expect(trialOver(start, now)).toBe(now - ago(d) > 7 * DAY);
      expect(trialDaysLeft(start, now)).toBe(Math.max(0, 7 - Math.floor((now - ago(d)) / DAY)));
      expect(trialPercent(start, now)).toBe(Math.min(100, Math.max(0, (Math.floor((now - ago(d)) / DAY) / 7) * 100)));
    }
    expect(trialStart(ago(3), undefined, now)).toBe(ago(3));
  });
  it("counts from the first open for a quiz account", () => {
    const open = (quiz: { app_opened_at: string | null }) => { const s = trialStart(ago(20), quiz, now); return [trialOver(s, now), trialDaysLeft(s, now)]; };
    expect(open({ app_opened_at: null })).toEqual([false, 7]);
    expect(open(at(0))).toEqual([false, 7]);
    expect(open(at(6))).toEqual([false, 1]);
    expect(open(at(8))).toEqual([true, 0]);
  });
});
