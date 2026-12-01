import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { completePlanDay, logPlanWorkout } from "../plan-progress.server";
import { advancePlan, planWorkoutsDone } from "../workout-plans";
import { linkWorkoutToCheckIns } from "../lifts.server";
import { planTagsForCheckIns } from "../plan-progress.server";

const base = "http://127.0.0.1:8001";
const key = () => process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
async function request<T>(path: string, token = key(), method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(base + path, { method, headers: { apikey: key(), Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (!response.ok) {
    const error = await response.json() as { message?: string; msg?: string };
    throw new Error(error.message ?? error.msg ?? `Draft request failed (${response.status})`);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}
function one<T>(rows: T[]): T { const row = rows[0]; if (!row) throw new Error("Missing test row"); return row; }
type Run = { id: string; current_week: number; next_day: number; status: string };
type Log = { week: number; day_number: number; check_in_id: string | null; session_id: string | null };

// Temporary rows only in this draft, all removed in afterAll. No seed/migration data.
describe.skipIf(!process.env["PGHOST"] || !key())("plan progress on finished workout", () => {
  const users: string[] = [];
  let owner = "";
  let token = "";
  let group = "";
  let planId = "";
  let runId = "";
  let db: SupabaseClient;
  let otherDb: SupabaseClient;
  const planName = "Completion test " + randomUUID();
  const slug = "completion-" + randomUUID();
  beforeAll(async () => {
    const makeUser = async () => {
      const email = randomUUID() + "@example.com", password = randomUUID();
      const user = await request<{ id: string }>("/auth/v1/admin/users", key(), "POST", { email, password, email_confirm: true });
      users.push(user.id);
      const auth = await request<{ access_token: string }>("/auth/v1/token?grant_type=password", key(), "POST", { email, password });
      const client = createClient(base, key(), { global: { headers: { Authorization: `Bearer ${auth.access_token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
      return { id: user.id, token: auth.access_token, client };
    };
    const me = await makeUser(); owner = me.id; token = me.token; db = me.client;
    otherDb = (await makeUser()).client;
    group = one(await request<{ id: string }[]>("/rest/v1/groups", key(), "POST", { name: "Completion test", owner_id: owner, frequency: "weekly", days_per_week: 3 })).id;
    await request("/rest/v1/group_members", key(), "POST", { group_id: group, user_id: owner });
    planId = one(await request<{ id: string }[]>("/rest/v1/plans", key(), "POST", { slug, name: planName, goal: "strength", level: "beginner", weeks: 2, days_per_week: 2, minutes: "20", equipment_key: "none", summary: "Temporary test", progression_rule: "Temporary test", safety_note: "Temporary test" })).id;
  });
  beforeEach(async () => {
    await request(`/rest/v1/user_plans?user_id=eq.${owner}`, key(), "DELETE");
    runId = one(await request<Run[]>("/rest/v1/user_plans", token, "POST", { user_id: owner, plan_id: planId })).id;
  });
  afterAll(async () => {
    if (owner) await request(`/rest/v1/user_plans?user_id=eq.${owner}`, key(), "DELETE");
    if (group) await request(`/rest/v1/groups?id=eq.${group}`, key(), "DELETE");
    if (planId) await request(`/rest/v1/plans?id=eq.${planId}`, key(), "DELETE");
    for (const id of users) await request(`/auth/v1/admin/users/${id}`, key(), "DELETE");
  });
  const input = (week = 1, day = 1) => ({ userPlanId: runId, week, day });
  const readRun = async () => one(await request<Run[]>(`/rest/v1/user_plans?id=eq.${runId}`, token));
  const logs = () => request<Log[]>(`/rest/v1/plan_workout_logs?user_plan_id=eq.${runId}`, token);
  async function session(week = 1, day = 1) {
    return one(await request<{ id: string }[]>("/rest/v1/workout_sessions", key(), "POST", { user_id: owner, group_id: group, local_date: "2026-12-01", status: "completed", logged_at: new Date().toISOString(), summary: { plan: { name: planName, week, day } } })).id;
  }
  async function checkIn() {
    return one(await request<{ id: string }[]>("/rest/v1/check_ins", key(), "POST", { user_id: owner, group_id: group, checkin_date: "2026-12-01" })).id;
  }
  it("finish without check-in counts exactly once and grants no crew check-in", async () => {
    const id = await session();
    const first = await completePlanDay(db, input(), [], id);
    expect(first).toMatchObject({ nextWeek: 1, nextDay: 2, completed: false });
    expect(await completePlanDay(db, input(), [], id)).toEqual(first);
    expect(await readRun()).toMatchObject({ current_week: 1, next_day: 2, status: "active" });
    expect(await logs()).toHaveLength(1);
    expect(planWorkoutsDone(await logs())).toBe(1);
    expect(await request(`/rest/v1/check_ins?user_id=eq.${owner}`, token)).toEqual([]);
  });
  it("finish then check-in counts once and attaches each crew copy idempotently", async () => {
    const sessionId = await session();
    const first = await completePlanDay(db, input(), [], sessionId);
    const ci = await checkIn();
    const otherCopy = await checkIn();
    expect(await logPlanWorkout(db, owner, input(), [ci, otherCopy])).toEqual(first);
    expect(await logPlanWorkout(db, owner, input(), [ci, otherCopy])).toEqual(first);
    expect(await linkWorkoutToCheckIns(db, owner, sessionId, [ci, otherCopy])).toBe(true);
    expect((await planTagsForCheckIns(db, [ci, otherCopy])).get(ci)).toEqual({ name: planName, slug, week: 1, day: 1 });
    expect((await planTagsForCheckIns(db, [ci, otherCopy])).get(otherCopy)).toEqual({ name: planName, slug, week: 1, day: 1 });
    expect((await logs()).filter(l => l.check_in_id === ci)).toHaveLength(1);
    expect((await logs()).filter(l => l.check_in_id === otherCopy)).toHaveLength(1);
    expect(planWorkoutsDone(await logs())).toBe(1);
    expect(await readRun()).toMatchObject({ current_week: 1, next_day: 2 });
  });
  it("the last day completes the plan and a later check-in retains its celebration result", async () => {
    for (const [week, day] of [[1, 1], [1, 2], [2, 1], [2, 2]] as const) {
      const result = await completePlanDay(db, input(week, day), [], await session(week, day));
      const next = advancePlan({ week, day }, { weeks: 2, daysPerWeek: 2 });
      expect(result).toEqual({ slug, planName, completed: next.completed, nextWeek: next.week, nextDay: next.day });
    }
    expect(await readRun()).toMatchObject({ status: "completed", current_week: 2, next_day: 2 });
    expect(planWorkoutsDone(await logs())).toBe(4);
    expect(await logPlanWorkout(db, owner, input(2, 2), [await checkIn()])).toMatchObject({ completed: true, slug });
    expect(planWorkoutsDone(await logs())).toBe(4);
  });
  it("concurrent finishes advance once", async () => {
    const id = await session();
    const results = await Promise.all([completePlanDay(db, input(), [], id), completePlanDay(db, input(), [], id)]);
    expect(results[0]).toEqual(results[1]);
    expect(planWorkoutsDone(await logs())).toBe(1);
    expect(await readRun()).toMatchObject({ next_day: 2 });
  });
  it("check-in can count when finish failed, but invalid attachments roll back everything", async () => {
    await expect(completePlanDay(db, input(), [randomUUID()])).rejects.toThrow();
    expect(await logs()).toHaveLength(0);
    expect(await readRun()).toMatchObject({ next_day: 1 });
    expect(await logPlanWorkout(db, owner, input(), [await checkIn()])).toMatchObject({ nextDay: 2 });
  });
  it("rejects another member's run and uncompleted sessions", async () => {
    const id = await session();
    await expect(completePlanDay(otherDb, input(), [], id)).rejects.toThrow();
    await request(`/rest/v1/workout_sessions?id=eq.${id}`, key(), "PATCH", { status: "active", logged_at: null });
    await expect(completePlanDay(db, input(), [], id)).rejects.toThrow();
    expect(planWorkoutsDone(await logs())).toBe(0);
    expect(await readRun()).toMatchObject({ next_day: 1 });
  });
  it("rejects a new day with neither a finished session nor a check-in", async () => {
    await expect(completePlanDay(db, input())).rejects.toThrow("Finished workout or check-in is required");
    expect(await logs()).toHaveLength(0);
    expect(await readRun()).toMatchObject({ next_day: 1 });
  });
  it("a finish racing with its check-in still counts once", async () => {
    const id = await session();
    const ci = await checkIn();
    const [finished, posted] = await Promise.all([completePlanDay(db, input(), [], id), logPlanWorkout(db, owner, input(), [ci])]);
    expect(finished).toEqual(posted);
    expect(planWorkoutsDone(await logs())).toBe(1);
    expect((await logs()).filter(l => l.check_in_id === ci)).toHaveLength(1);
    expect(await readRun()).toMatchObject({ next_day: 2 });
  });
});
