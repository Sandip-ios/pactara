import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { endMealPlan } from "../meal-plans/meal-plan-page.server";

const base = "http://127.0.0.1:8001";
const key = () => process.env["SUPABASE_SERVICE_ROLE_KEY"]!;
const anon = () => process.env["SUPABASE_PUBLISHABLE_KEY"] ?? key();
const users: { id: string; db: SupabaseClient }[] = [];
async function post(path: string, body: unknown) {
  const r = await fetch(base + path, { method: "POST", headers: { apikey: key(), Authorization: `Bearer ${key()}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("Test setup unavailable");
  return r.json();
}

describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("Ending a meal plan", () => {
  beforeAll(async () => {
    for (let i = 0; i < 2; i++) {
      const email = `emp-test-${randomUUID()}@example.com`; const password = randomUUID();
      const u = await post("/auth/v1/admin/users", { email, password, email_confirm: true });
      const s = await post("/auth/v1/token?grant_type=password", { email, password });
      users.push({ id: u.id, db: createClient(base, anon(), { global: { headers: { Authorization: `Bearer ${s.access_token}` } }, auth: { persistSession: false, autoRefreshToken: false } }) });
    }
  });
  afterAll(async () => {
    const admin = createClient(base, key(), { auth: { persistSession: false } });
    for (const u of users) await admin.auth.admin.deleteUser(u.id);
  });

  it("another member can't end it; the owner can, and eaten ticks stay", async () => {
    const [a, b] = users as [typeof users[0], typeof users[0]];
    await a.db.from("member_meal_plans").upsert({ user_id: a.id, plan_slug: "classic-lean", started_on: "2026-11-23" });
    await a.db.from("meal_plan_eaten").insert({ user_id: a.id, plan_slug: "classic-lean", eaten_on: "2026-11-23", slot: "dinner" });

    await endMealPlan({ supabase: b.db, userId: a.id }, "classic-lean");
    expect((await a.db.from("member_meal_plans").select("plan_slug")).data).toEqual([{ plan_slug: "classic-lean" }]);

    await endMealPlan({ supabase: a.db, userId: a.id }, "keto-lean");
    expect((await a.db.from("member_meal_plans").select("plan_slug")).data).toEqual([{ plan_slug: "classic-lean" }]);

    await endMealPlan({ supabase: a.db, userId: a.id }, "classic-lean");
    expect((await a.db.from("member_meal_plans").select("plan_slug")).data).toEqual([]);
    expect((await a.db.from("meal_plan_eaten").select("slot")).data).toEqual([{ slot: "dinner" }]);
  });
});
