import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import { saveCompletedLoggedSession } from "../lifts.server";

type Row = Record<string, unknown>;
function fakeDb(existing: Row | null, failSession = false) {
  const sessions: Row[] = existing ? [existing] : [];
  const sets: Row[] = [];
  const from = (table: string) => {
    const filters: [string, unknown][] = [];
    let patch: Row | null = null, insert: Row[] | null = null;
    const data = () => {
      if (table === "profiles") return [{ timezone: "UTC", weight_unit: "kg" }];
      if (table === "exercises") return [{ id: "row", name: "Row", log_type: "reps" }];
      if (table === "group_members") return [{ user_id: "u", group_id: "g" }];
      const rows = table === "workout_sessions" ? sessions : table === "workout_set_logs" ? sets : [];
      if (table === "workout_sessions" && failSession && (patch || insert)) return [];
      if (insert) {
        const added = insert.map(r => ({ id: "new-session", ...r }));
        rows.push(...added); insert = null; return added;
      }
      const found = rows.filter(r => filters.every(([key, value]) => r[key] === value));
      if (patch) for (const row of found) Object.assign(row, patch);
      return found;
    };
    const run = () => ({ data: data(), error: table === "workout_sessions" && failSession && patch ? { message: "Save failed" } : null });
    const builder = {
      select: () => builder, limit: () => builder, order: () => builder, is: () => builder,
      in: () => builder,
      eq: (key: string, value: unknown) => { filters.push([key, value]); return builder; },
      update: (value: Row) => { patch = value; return builder; },
      insert: (value: Row | Row[]) => { insert = Array.isArray(value) ? value : [value]; return builder; },
      maybeSingle: async () => { const res = run(); return { ...res, data: res.data[0] ?? null }; },
      then: (resolve: (value: ReturnType<typeof run>) => unknown) => Promise.resolve(run()).then(resolve),
    };
    return builder;
  };
  return { db: { from } as unknown as SupabaseClient, sessions, sets };
}
describe("finished logged workout status", () => {
  it("stores a finished active workout as completed without claiming proof", async () => {
    const { db, sessions } = fakeDb({ id: "s", user_id: "u", status: "active", proof_completed: false });
    expect(await saveCompletedLoggedSession(db, "u", "s", { logged_at: "2026-12-01T02:00:00Z", summary: { sets: 1 } })).toBe("s");
    expect(sessions[0]).toMatchObject({ status: "completed", logged_at: "2026-12-01T02:00:00Z", summary: { sets: 1 }, proof_completed: false });
  });
  it("stores a finished workout as completed when a session must be created", async () => {
    const { db, sessions } = fakeDb(null);
    expect(await saveCompletedLoggedSession(db, "u", null, { logged_at: "2026-12-01T02:00:00Z" }, { group_id: "g", local_date: "2026-12-01", started_at: "2026-12-01T01:00:00Z" })).toBe("new-session");
    expect(sessions[0]).toMatchObject({ user_id: "u", status: "completed", logged_at: "2026-12-01T02:00:00Z" });
  });
  it("a finish retry retains saved history and completed state", async () => {
    const { db, sessions } = fakeDb({ id: "s", user_id: "u", status: "completed", logged_at: "2026-12-01T02:00:00Z", summary: { sets: 1 } });
    await saveCompletedLoggedSession(db, "u", "s", {});
    expect(sessions[0]).toMatchObject({ status: "completed", logged_at: "2026-12-01T02:00:00Z", summary: { sets: 1 } });
  });
  it("does not report a successful finish when the session write fails", async () => {
    const { db } = fakeDb({ id: "s", user_id: "u", status: "active" }, true);
    await expect(saveCompletedLoggedSession(db, "u", "s", {})).rejects.toThrow("Save failed");
  });
});
