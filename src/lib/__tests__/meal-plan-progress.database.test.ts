import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const base = "http://127.0.0.1:8001";
const key = () => process.env["SUPABASE_SERVICE_ROLE_KEY"]!;
const anon = () => process.env["SUPABASE_PUBLISHABLE_KEY"] ?? key();
const users: { id: string; db: SupabaseClient }[] = [];
async function post(path: string, body: unknown) {
  const r = await fetch(base + path, { method: "POST", headers: { apikey: key(), Authorization: `Bearer ${key()}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("Test setup unavailable");
  return r.json();
}

describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("Meal plan progress is owner-only", () => {
  beforeAll(async () => {
    for (let i = 0; i < 2; i++) {
      const email = `mpp-test-${randomUUID()}@example.com`; const password = randomUUID();
      const u = await post("/auth/v1/admin/users", { email, password, email_confirm: true });
      const s = await post("/auth/v1/token?grant_type=password", { email, password });
      users.push({ id: u.id, db: createClient(base, anon(), { global: { headers: { Authorization: `Bearer ${s.access_token}` } }, auth: { persistSession: false, autoRefreshToken: false } }) });
    }
  });
  afterAll(async () => {
    const admin = createClient(base, key(), { auth: { persistSession: false } });
    for (const u of users) await admin.auth.admin.deleteUser(u.id);
  });

  it("lets a member write and read only their own plan and ticks", async () => {
    const [a, b] = users as [typeof users[0], typeof users[0]];
    expect((await a.db.from("member_meal_plans").upsert({ user_id: a.id, plan_slug: "classic-lean", started_on: "2026-11-23" })).error).toBeNull();
    expect((await a.db.from("meal_plan_eaten").insert({ user_id: a.id, plan_slug: "classic-lean", eaten_on: "2026-11-23", slot: "dinner" })).error).toBeNull();
    expect((await b.db.from("member_meal_plans").select("*")).data).toEqual([]);
    expect((await b.db.from("meal_plan_eaten").select("*")).data).toEqual([]);
    expect((await b.db.from("member_meal_plans").insert({ user_id: a.id, plan_slug: "keto-lean", started_on: "2026-11-23" })).error).not.toBeNull();
    expect((await b.db.from("meal_plan_eaten").insert({ user_id: a.id, plan_slug: "classic-lean", eaten_on: "2026-11-24", slot: "lunch" })).error).not.toBeNull();
    await b.db.from("meal_plan_eaten").delete().eq("user_id", a.id);
    expect((await a.db.from("meal_plan_eaten").select("slot")).data).toEqual([{ slot: "dinner" }]);
    await b.db.from("member_meal_plans").update({ plan_slug: "keto-lean" }).eq("user_id", a.id);
    expect((await a.db.from("member_meal_plans").select("plan_slug").single()).data?.plan_slug).toBe("classic-lean");
  });
});
