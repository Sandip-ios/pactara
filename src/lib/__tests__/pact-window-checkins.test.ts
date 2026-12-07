import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { daysShownUp } from "@/lib/pact-cycle";
import { loadOwnPactWindowCheckIns } from "@/lib/pact-window-checkins.server";

describe("finished pact check-in window", () => {
  it("loads a pact that ended over a month ago without a 120-day lookback", async () => {
    const calls: { method: string; column: string; value: string }[] = [];
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn((column: string, value: string) => {
        calls.push({ method: "eq", column, value });
        return query;
      }),
      gte: vi.fn((column: string, value: string) => {
        calls.push({ method: "gte", column, value });
        return query;
      }),
      lte: vi.fn((column: string, value: string) => {
        calls.push({ method: "lte", column, value });
        return query;
      }),
      limit: vi.fn(async () => ({
        data: [
          { group_id: "old", user_id: "u1", checkin_date: "2026-01-01" },
          { group_id: "old", user_id: "u1", checkin_date: "2026-01-01" },
          { group_id: "old", user_id: "u1", checkin_date: "2026-01-30" },
        ],
        error: null,
      })),
    };
    const rpc = vi.fn(() => query);
    const supabase = { rpc } as unknown as SupabaseClient;

    const byCrew = await loadOwnPactWindowCheckIns(supabase, "u1", [
      { crewId: "old", start: "2026-01-01", lastDay: "2026-01-30" },
    ]);

    expect(calls).toContainEqual({ method: "gte", column: "checkin_date", value: "2026-01-01" });
    expect(calls).toContainEqual({ method: "lte", column: "checkin_date", value: "2026-01-30" });
    expect(daysShownUp(byCrew.get("old") ?? [], "2026-01-01", 30)).toBe(2);
  });
});
