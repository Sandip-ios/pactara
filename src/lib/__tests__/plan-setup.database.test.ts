import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadDailyInputs } from "../daily-workout.server";
import { MEAL_PLAN_CATALOG } from "../meal-plans/content.server";
import { loadTrainingSplit, savePlanSetupFor, type PlanSetupInput } from "../plan-setup.server";
import { partForDate } from "../training-split";

const base = "http://127.0.0.1:8001";
const key = () => process.env["SUPABASE_SERVICE_ROLE_KEY"]!;
const admin = () => createClient(base, key(), { auth: { persistSession: false, autoRefreshToken: false } });
const accounts: { id: string; client: SupabaseClient }[] = [];
async function post(path: string, body: unknown) {
  const r = await fetch(base + path, { method: "POST", headers: { apikey: key(), Authorization: `Bearer ${key()}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("Test setup unavailable");
  return r.json();
}
const ctx = (i: number) => ({ userId: accounts[i]!.id, supabase: accounts[i]!.client });
const one = async <T,>(q: PromiseLike<{ data: T[] | null; error: unknown }>) => { const r = await q; expect(r.error).toBeNull(); return r.data ?? []; };

// Wednesday.
const today = "2026-12-23";
const work: PlanSetupInput = { want: "work", goal: "muscle", experience: "regular", equipment: ["gym"], days: [0, 2, 4], split: "full", today };
const meal = { diet: "classic", avoid: ["None"], dislikes: ["Olives"], rhythm: "3-meals" };
const tag = randomUUID().slice(0, 8);
const addedMealPlans: string[] = [];
const planIds: Record<string, string> = {};
const ADULT = 8;

describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("Plan setup save", () => {
  beforeAll(async () => {
    // 0-7 adults, 8 under 18, 9 an adult.
    for (let i = 0; i <= ADULT + 1; i++) {
      const email = `setup-test-${randomUUID()}@example.com`; const password = randomUUID();
      const u = await post("/auth/v1/admin/users", { email, password, email_confirm: true });
      const s = await post("/auth/v1/token?grant_type=password", { email, password });
      accounts.push({ id: u.id, client: createClient(base, key(), { global: { headers: { Authorization: `Bearer ${s.access_token}` } }, auth: { persistSession: false, autoRefreshToken: false } }) });
      await admin().from("profiles").update({ birthday: i === ADULT ? "2012-01-01" : "1996-01-01" }).eq("id", u.id);
    }
    // The draft has no meal plan or workout plan catalog: add what's missing for the run, minus keto, and take it out afterwards.
    const have = new Set((await one(admin().from("meal_plans").select("slug"))).map((r) => r.slug as string));
    const rows = MEAL_PLAN_CATALOG.filter((p) => !have.has(p.slug) && p.slug !== "keto-lean").map((p) => ({
      slug: p.slug, name: p.name, summary: p.summary, weeks: p.weeks, days_per_week: p.days_per_week, goals: p.goals, diets: p.diets, primary_diet: p.primary_diet,
      free_from: p.free_from, free_from_with_swaps: p.free_from_with_swaps, ingredients: p.ingredients, rhythms: p.rhythms, tags: p.tags, published: true, sort_order: p.sort_order,
    }));
    if (rows.length) expect((await admin().from("meal_plans").insert(rows)).error).toBeNull();
    addedMealPlans.push(...rows.map((r) => r.slug));
    for (const [goal, equipment_key] of [["run", "shoes"], ["beginner", "none"], ["muscle", "gym"]] as const) {
      const { data, error } = await admin().from("plans").insert({
        slug: `setup-test-${goal}-${tag}`, name: `Setup test ${goal}`, goal, level: "Beginner", weeks: 4, days_per_week: 3, minutes: "20", summary: "Test", progression_rule: "Test", safety_note: "Test",
        equipment_key, is_published: true, sort_order: 9000,
      }).select("id").single();
      expect(error).toBeNull();
      planIds[goal] = data!.id as string;
      expect((await admin().from("plan_days").insert([1, 2, 3].map((n) => ({ plan_id: data!.id, day_number: n, week_number: null, title: `Day ${n} ${goal}` })))).error).toBeNull();
    }
  }, 60000);
  afterAll(async () => {
    for (const a of accounts) await admin().auth.admin.deleteUser(a.id);
    const ids = Object.values(planIds);
    if (ids.length) {
      await admin().from("user_plans").delete().in("plan_id", ids);
      await admin().from("plan_days").delete().in("plan_id", ids);
      await admin().from("plans").delete().in("id", ids);
    }
    if (addedMealPlans.length) await admin().from("meal_plans").delete().in("slug", addedMealPlans);
  }, 60000);

  it("workouts only: saves the answers, the setup and the split, and no meal plan", async () => {
    const r = await savePlanSetupFor(ctx(0), work);
    expect(r).toMatchObject({ conflict: null, mealPlan: null, workout: { kind: "split", split: "full", label: "Full Body", startsOn: today, days: [2, 4, 0] } });
    if (r.conflict || r.workout?.kind !== "split") throw new Error("expected a split");
    expect(r.workout.week.map((d) => (d.rest ? "rest" : d.part))).toEqual(["Full Body", "rest", "Full Body", "rest", "Full Body", "rest", "rest"]);
    expect(r.workout.week.filter((d) => !d.rest && d.abs)).toHaveLength(2);
    expect(r.workout.week.filter((d) => !d.rest && d.calves)).toHaveLength(3);
    const db = ctx(0).supabase;
    expect(await one(db.from("training_splits").select("split, days, starts_on"))).toEqual([{ split: "full", days: [2, 4, 0], starts_on: today }]);
    expect(await one(db.from("match_setups").select("equipment, level, goal, minutes"))).toEqual([{ equipment: ["gym"], level: "intermediate", goal: "muscle", minutes: 60 }]);
    expect(await one(db.from("plan_answers").select("workout_goal, experience, equipment, days, meal_goal, diet, allergies, meal_rhythm")))
      .toEqual([{ workout_goal: "muscle", experience: "regular", equipment: ["gym"], days: 3, meal_goal: null, diet: null, allergies: null, meal_rhythm: null }]);
    expect(await one(db.from("member_meal_plans").select("plan_slug"))).toEqual([]);
    expect(await one(db.from("user_plans").select("id"))).toEqual([]);
    expect(await loadTrainingSplit(ctx(0), today)).toEqual({ split: "full", label: "Full Body", startsOn: today, days: [2, 4, 0], week: r.workout.week });
    expect((await loadDailyInputs(db, ctx(0).userId, today)).split).toEqual({ split: "full", days: [2, 4, 0], startsOn: today, position: 0, lastDoneOn: null, lastDonePart: null });
  });

  it("a retry changes nothing: one row each, same reply", async () => {
    const both: PlanSetupInput = { ...work, want: "both", goal: "glutes", split: "gl", days: [1, 3, 5, 6], experience: "new", equipment: ["dumbbells", "band"], ...meal };
    const first = await savePlanSetupFor(ctx(1), both);
    const db = ctx(1).supabase;
    const before = { split: await one(db.from("training_splits").select("*")), meal: await one(db.from("member_meal_plans").select("*")) };
    const second = await savePlanSetupFor(ctx(1), both);
    // A late retry on another day keeps the same start and order.
    const third = await savePlanSetupFor(ctx(1), { ...both, today: "2026-12-26" });
    expect(second).toEqual(first);
    // The saved split is the same; only the weekday labels follow the day it is read on.
    const { week: _w1, ...firstSplit } = (first.conflict === null && first.workout ? first.workout : {}) as { week?: unknown };
    const { week: _w3, ...thirdSplit } = (third.conflict === null && third.workout ? third.workout : {}) as { week?: unknown };
    expect(thirdSplit).toEqual(firstSplit);
    expect(await one(db.from("training_splits").select("*"))).toEqual(before.split);
    expect(await one(db.from("member_meal_plans").select("*"))).toEqual(before.meal);
    expect(await one(db.from("match_setups").select("user_id"))).toHaveLength(1);
    expect(await one(db.from("plan_answers").select("user_id"))).toHaveLength(1);
    // Both: glutes trains by the Glute Focus split and eats to build muscle.
    expect(first).toMatchObject({ conflict: null, workout: { kind: "split", split: "gl", days: [3, 5, 6, 1] }, mealPlan: { slug: "classic-build", name: "Classic Build", startedOn: "2026-12-21" } });
    expect(await one(db.from("match_setups").select("equipment, level, goal, minutes"))).toEqual([{ equipment: ["dumbbells", "bands"], level: "beginner", goal: "muscle", minutes: 60 }]);
    expect(await one(db.from("plan_answers").select("workout_goal, days, meal_goal, diet, allergies, restrictions, dislikes, meal_rhythm")))
      .toEqual([{ workout_goal: "glutes", days: 4, meal_goal: "build-muscle", diet: "classic", allergies: [], restrictions: [], dislikes: ["Olives"], meal_rhythm: "3-meals" }]);
  });

  it("meals only: starts the meal plan on this week's Monday and leaves training alone", async () => {
    const db = ctx(2).supabase;
    // Answers they were not asked stay as they are.
    await db.from("plan_answers").upsert({ user_id: ctx(2).userId, workout_goal: "run", experience: "some", days: 4 });
    const r = await savePlanSetupFor(ctx(2), { want: "meals", goal: "fat_loss", diet: "vegetarian", avoid: ["Peanuts", "Halal"], dislikes: [], rhythm: "3-meals-snacks", today });
    expect(r).toMatchObject({ conflict: null, workout: null, mealPlan: { slug: "veggie-protein", startedOn: "2026-12-21" } });
    if (r.conflict || !r.mealPlan) throw new Error("expected a meal plan");
    expect(r.mealPlan.today.length).toBeGreaterThanOrEqual(3);
    expect(r.mealPlan.today.map((m) => m.slot).slice(0, 3)).toEqual(["breakfast", "lunch", "dinner"]);
    expect(r.mealPlan.today.every((m) => typeof m.name === "string" && m.name.length > 0)).toBe(true);
    expect(await one(db.from("member_meal_plans").select("plan_slug, started_on"))).toEqual([{ plan_slug: "veggie-protein", started_on: "2026-12-21" }]);
    expect(await one(db.from("plan_answers").select("workout_goal, experience, days, meal_goal, diet, allergies, restrictions")))
      .toEqual([{ workout_goal: "run", experience: "some", days: 4, meal_goal: "lose-fat", diet: "vegetarian", allergies: ["Peanuts"], restrictions: ["Halal"] }]);
    expect(await one(db.from("training_splits").select("user_id"))).toEqual([]);
    expect(await one(db.from("match_setups").select("user_id"))).toEqual([]);
  });

  it("no safe meal plan: saves the answers and starts nothing", async () => {
    const r = await savePlanSetupFor(ctx(3), { want: "meals", goal: "fat_loss", diet: "keto", avoid: ["Shellfish"], dislikes: [], rhythm: "3-meals", today });
    expect(r).toEqual({ conflict: null, workout: null, mealPlan: null });
    expect(await one(ctx(3).supabase.from("member_meal_plans").select("plan_slug"))).toEqual([]);
    expect(await one(ctx(3).supabase.from("plan_answers").select("diet, allergies"))).toEqual([{ diet: "keto", allergies: ["Shellfish"] }]);
  });

  it("under 18: only Fuel my training or Eat healthier, and keto or 16:8 are refused", async () => {
    const teen = ctx(ADULT);
    await expect(savePlanSetupFor(teen, { ...work, want: "both", ...meal, diet: "keto" })).rejects.toThrow();
    await expect(savePlanSetupFor(teen, { ...work, want: "both", ...meal, rhythm: "16-8" })).rejects.toThrow();
    expect(await one(teen.supabase.from("plan_answers").select("user_id"))).toEqual([]);
    expect(await one(teen.supabase.from("training_splits").select("user_id"))).toEqual([]);
    const r = await savePlanSetupFor(teen, { ...work, want: "both", ...meal });
    expect(r).toMatchObject({ conflict: null, workout: { kind: "split" }, mealPlan: { slug: "classic-fuel" } });
    expect(await one(teen.supabase.from("plan_answers").select("meal_goal"))).toEqual([{ meal_goal: "fuel-training" }]);
    const lose = await savePlanSetupFor(teen, { want: "meals", goal: "fat_loss", ...meal, today });
    expect(lose).toMatchObject({ mealPlan: { slug: "classic-everyday" } });
    expect(await one(teen.supabase.from("plan_answers").select("meal_goal"))).toEqual([{ meal_goal: "eat-healthier" }]);
  });

  it("an active workout plan: nothing is saved until they choose to replace it", async () => {
    const c = ctx(4);
    const run = await c.supabase.from("user_plans").insert({ user_id: c.userId, plan_id: planIds["muscle"]! }).select("id").single();
    expect(run.error).toBeNull();
    await c.supabase.from("match_setups").upsert({ user_id: c.userId, equipment: ["bodyweight"], level: "beginner", goal: "active", minutes: 30 });
    const r = await savePlanSetupFor(c, { ...work, want: "both", ...meal });
    expect(r).toEqual({ conflict: "active-plan", planName: "Setup test muscle" });
    expect(await one(c.supabase.from("training_splits").select("user_id"))).toEqual([]);
    expect(await one(c.supabase.from("plan_answers").select("user_id"))).toEqual([]);
    expect(await one(c.supabase.from("member_meal_plans").select("user_id"))).toEqual([]);
    expect(await one(c.supabase.from("match_setups").select("goal, minutes"))).toEqual([{ goal: "active", minutes: 30 }]);
    expect(await one(c.supabase.from("user_plans").select("status"))).toEqual([{ status: "active" }]);

    const replaced = await savePlanSetupFor(c, { ...work, want: "both", ...meal, replacePlan: true });
    expect(replaced).toMatchObject({ conflict: null, workout: { kind: "split", split: "full" }, mealPlan: { slug: "classic-build" } });
    // Ended like the plan page's End plan: stopped, not deleted.
    expect(await one(c.supabase.from("user_plans").select("id, status"))).toEqual([{ id: run.data!.id, status: "stopped" }]);
    // Their existing minutes stay.
    expect(await one(c.supabase.from("match_setups").select("goal, level, minutes"))).toEqual([{ goal: "muscle", level: "intermediate", minutes: 30 }]);
    expect(await savePlanSetupFor(c, { ...work, want: "both", ...meal })).toEqual(replaced);
  });

  it("run, get moving and mobility start the best ready-made plan of that goal, with no split", async () => {
    const c = ctx(5);
    const input: PlanSetupInput = { want: "work", goal: "run", experience: "new", equipment: ["none"], days: [5, 1, 3], today };
    const r = await savePlanSetupFor(c, input);
    expect(r).toEqual({ conflict: null, mealPlan: null, workout: { kind: "plan", slug: `setup-test-run-${tag}`, name: "Setup test run", trainingDays: [1, 3, 5], startsOn: today, days: [1, 2, 3].map((n) => ({ dayNumber: n, title: `Day ${n} run`, minutes: null })) } });
    expect(await one(c.supabase.from("user_plans").select("plan_id, status, training_days, starts_on"))).toEqual([{ plan_id: planIds["run"], status: "active", training_days: [1, 3, 5], starts_on: today }]);
    expect(await one(c.supabase.from("training_splits").select("user_id"))).toEqual([]);
    expect(await one(c.supabase.from("match_setups").select("user_id"))).toEqual([]);
    expect(await one(c.supabase.from("plan_answers").select("workout_goal, days"))).toEqual([{ workout_goal: "run", days: 3 }]);
    // Retry, even days later: still one run with its start date.
    expect(await savePlanSetupFor(c, { ...input, today: "2026-12-28" })).toEqual(r);
    expect(await one(c.supabase.from("user_plans").select("id"))).toHaveLength(1);
    // A split given by mistake for such a goal is ignored.
    const moving = await savePlanSetupFor(ctx(6), { want: "work", goal: "beginner", experience: "new", equipment: ["gym"], days: [0], split: "full", today });
    expect(moving).toMatchObject({ workout: { kind: "plan", slug: `setup-test-beginner-${tag}`, trainingDays: [0] } });
    expect(await one(ctx(6).supabase.from("training_splits").select("user_id"))).toEqual([]);
  });

  it("refuses a split that isn't offered for the days, and missing answers", async () => {
    const c = ctx(7);
    await expect(savePlanSetupFor(c, { ...work, split: "ppl", days: [0, 1] })).rejects.toThrow();
    await expect(savePlanSetupFor(c, { ...work, split: undefined })).rejects.toThrow();
    await expect(savePlanSetupFor(c, { ...work, days: [] })).rejects.toThrow();
    await expect(savePlanSetupFor(c, { want: "meals", goal: "muscle", diet: "classic", today })).rejects.toThrow();
    expect(await one(c.supabase.from("plan_answers").select("user_id"))).toEqual([]);
    expect(await one(c.supabase.from("training_splits").select("user_id"))).toEqual([]);
    // All seven days: six workouts and a Mobility day.
    const week = await savePlanSetupFor(c, { ...work, split: "ppl", days: [0, 1, 2, 3, 4, 5, 6] });
    if (week.conflict || week.workout?.kind !== "split") throw new Error("expected a split");
    expect(week.workout.days).toEqual([2, 3, 4, 5, 6, 0, 1]);
    expect(week.workout.week.map((d) => (d.rest ? "rest" : d.part))).toEqual(["Legs", "Mobility", "Push", "Pull", "Legs", "Push", "Pull"]);
    expect(await one(c.supabase.from("plan_answers").select("days"))).toEqual([{ days: 7 }]);
  });

  it("only the owner can read or change a split", async () => {
    const owner = ctx(0); const other = ctx(1).supabase;
    expect(await one(other.from("training_splits").select("*").eq("user_id", owner.userId))).toEqual([]);
    expect((await other.from("training_splits").insert({ user_id: owner.userId, split: "ul", days: [0, 1], starts_on: today })).error).not.toBeNull();
    await other.from("training_splits").update({ split: "ul" }).eq("user_id", owner.userId);
    await other.from("training_splits").delete().eq("user_id", owner.userId);
    expect(await one(owner.supabase.from("training_splits").select("split"))).toEqual([{ split: "full" }]);
    expect((await loadDailyInputs(other, owner.userId, today)).split).toBeNull();
    const anon = createClient(base, process.env["SUPABASE_ANON_KEY"] ?? process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "", { auth: { persistSession: false } });
    expect((await anon.from("training_splits").select("*")).data ?? []).toEqual([]);
  });

  it("a finished workout or check-in moves the split on once per local day, never on a rest day", async () => {
    const { advanceSplitFor } = await import("../split-progress.server");
    const c = ctx(0);
    const row = async () => (await one(c.supabase.from("training_splits").select("position, last_done_on")))[0];
    // Thursday is a rest day in this split.
    expect(await advanceSplitFor(c.supabase, c.userId, "2026-12-24")).toBe(false);
    expect(await row()).toEqual({ position: 0, last_done_on: null });
    expect(await advanceSplitFor(c.supabase, c.userId, today)).toBe(true);
    expect(await advanceSplitFor(c.supabase, c.userId, today)).toBe(false);
    expect(await row()).toEqual({ position: 1, last_done_on: today });
    // A day swapped to another body part leaves the split where it is.
    expect((await c.supabase.from("daily_workout_choices").upsert({ user_id: c.userId, local_date: "2026-12-25", focus: "push" }, { onConflict: "user_id,local_date" })).error).toBeNull();
    expect(await advanceSplitFor(c.supabase, c.userId, "2026-12-25")).toBe(false);
    expect(await advanceSplitFor(c.supabase, c.userId, "2026-12-28")).toBe(true);
    expect(await row()).toEqual({ position: 2, last_done_on: "2026-12-28" });
    // Nobody else can move it.
    expect(await advanceSplitFor(ctx(1).supabase, c.userId, "2026-12-30")).toBe(false);
    expect(await row()).toEqual({ position: 2, last_done_on: "2026-12-28" });
  });

  it("training on a rest day counts once when started as the next workout, and every move leaves one history row", async () => {
    const { advanceSplitFor } = await import("../split-progress.server");
    const c = ctx(0); const other = ctx(1).supabase;
    const logs = () => one(c.supabase.from("split_workout_logs").select("local_date, split, part, minutes").order("local_date"));
    expect(await logs()).toEqual([{ local_date: today, split: "full", part: "Full Body", minutes: null }, { local_date: "2026-12-28", split: "full", part: "Full Body", minutes: null }]);
    // Tuesday is a rest day: a plain check-in doesn't count, the wrong part doesn't, the next workout started from the app does.
    expect(await advanceSplitFor(c.supabase, c.userId, "2026-12-29")).toBe(false);
    expect(await advanceSplitFor(c.supabase, c.userId, "2026-12-29", { part: "Upper" })).toBe(false);
    expect(await advanceSplitFor(c.supabase, c.userId, "2026-12-29", { part: "Full Body", minutes: 41.4 })).toBe(true);
    expect(await advanceSplitFor(c.supabase, c.userId, "2026-12-29", { part: "Full Body" })).toBe(false);
    expect(await advanceSplitFor(c.supabase, c.userId, "2026-12-29")).toBe(false);
    expect((await one(c.supabase.from("training_splits").select("position, last_done_on")))[0]).toEqual({ position: 0, last_done_on: "2026-12-29" });
    expect((await logs()).at(-1)).toEqual({ local_date: "2026-12-29", split: "full", part: "Full Body", minutes: 41 });
    // Only the owner reads, adds or removes their history.
    expect(await one(other.from("split_workout_logs").select("*").eq("user_id", c.userId))).toEqual([]);
    expect((await other.from("split_workout_logs").insert({ user_id: c.userId, local_date: "2026-12-31", split: "full", part: "Full Body" })).error).not.toBeNull();
    await other.from("split_workout_logs").delete().eq("user_id", c.userId);
    expect((await c.supabase.from("split_workout_logs").update({ part: "Upper" }).eq("user_id", c.userId).select("part")).data ?? []).toEqual([]);
    expect((await logs()).length).toBe(3);
    const anon = createClient(base, process.env["SUPABASE_ANON_KEY"] ?? process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "", { auth: { persistSession: false } });
    expect((await anon.from("split_workout_logs").select("*")).data ?? []).toEqual([]);
  });

  it("crewmates can read only the training weekdays, and strangers nothing", async () => {
    const owner = ctx(0);
    const mine = await one(owner.supabase.rpc("crew_split_days") as never);
    expect(mine).toEqual([{ user_id: owner.userId, days: [2, 4, 0], starts_on: today }]);
    const stranger = await one(ctx(4).supabase.rpc("crew_split_days") as never) as { user_id: string }[];
    expect(stranger.some((r) => r.user_id === owner.userId)).toBe(false);
  });

  it("the database refuses days and splits that make no sense, and keeps 1 to 7 plan days", async () => {
    const c = ctx(3);
    const put = (split: string, days: number[]) => c.supabase.from("training_splits").upsert({ user_id: c.userId, split, days, starts_on: today });
    expect((await put("full", [0, 0])).error).not.toBeNull();
    expect((await put("full", [7])).error).not.toBeNull();
    expect((await put("full", [-1])).error).not.toBeNull();
    expect((await put("full", [])).error).not.toBeNull();
    expect((await put("full", [0, 1, 2, 3, 4, 5, 6, 0])).error).not.toBeNull();
    expect((await put("arms", [0])).error).not.toBeNull();
    expect((await put("ul", [6, 0])).error).toBeNull();
    const days = (n: number) => c.supabase.from("plan_answers").upsert({ user_id: c.userId, days: n });
    expect((await days(0)).error).not.toBeNull();
    expect((await days(8)).error).not.toBeNull();
    expect((await days(1)).error).toBeNull();
    expect((await days(7)).error).toBeNull();
  });
  it("changing days or split keeps the place, today's finished workout and the history; meals are not touched", async () => {
    const { advanceSplitFor } = await import("../split-progress.server");
    const { loadMyWeek } = await import("../my-week.server");
    const c = ctx(1); const db = c.supabase;
    const both: PlanSetupInput = { ...work, want: "work", goal: "glutes", split: "gl", days: [1, 3, 5, 6], experience: "new", equipment: ["dumbbells", "band"] };
    const meals = await one(db.from("member_meal_plans").select("*"));
    const row = async () => (await one(db.from("training_splits").select("split, days, starts_on, position, last_done_on")))[0];
    // Thursday: Glutes done, Upper is next.
    expect(await advanceSplitFor(db, c.userId, "2026-12-24")).toBe(true);
    await savePlanSetupFor(c, { ...both, days: [0, 2, 4, 6], today: "2026-12-24" });
    expect(await row()).toEqual({ split: "gl", days: [4, 6, 0, 2], starts_on: "2026-12-24", position: 1, last_done_on: "2026-12-24" });
    // Upper Lower has Upper first; Full Body has no Upper, so it starts from its first workout.
    await savePlanSetupFor(c, { ...both, days: [0, 2, 4, 6], split: "ul", today: "2026-12-24" });
    expect(await row()).toMatchObject({ split: "ul", position: 0, last_done_on: "2026-12-24" });
    expect(await advanceSplitFor(db, c.userId, "2026-12-24", { part: "Upper" })).toBe(false);
    expect(await one(db.from("split_workout_logs").select("local_date, split, part"))).toEqual([{ local_date: "2026-12-24", split: "gl", part: "Glutes" }]);
    expect(await one(db.from("member_meal_plans").select("*"))).toEqual(meals);
    const week = await loadMyWeek(c, "2026-12-24");
    expect(week).toMatchObject({ workouts: "split", hasMeals: true, trainedToday: true, weekStart: "2026-12-21", next: { date: "2026-12-25", item: { kind: "split", part: "Upper" } } });
    // By date, not by position: the week they started in begins on their first day.
    const thursday = week.days.find((d) => d.date === "2026-12-24")!;
    expect(thursday.slot).toMatchObject({ kind: "workout", status: "done", item: { part: "Glutes" } });
    expect(thursday.meals.filter((m) => !m.snack).map((m) => m.label)).toEqual(["Breakfast", "Lunch", "Dinner"]);
    expect(thursday.meals.every((m) => m.photo?.startsWith("/meal-photos/"))).toBe(true);
    expect(week.answers).toMatchObject({ want: "both", split: "ul", days: [0, 2, 4, 6], diet: "classic" });
    // Today's finished workout keeps its real name everywhere: Glutes, not the new split's workout before Upper.
    expect(partForDate((await loadDailyInputs(db, c.userId, "2026-12-24")).split, "2026-12-24")).toMatchObject({ rest: false, part: "Glutes" });
    expect((await loadTrainingSplit(c, "2026-12-24"))!.week[3]).toMatchObject({ rest: false, part: "Glutes" });
  });

  it("a workout done today keeps its name after a change of split, and after a change of days that keeps the split", async () => {
    const { advanceSplitFor } = await import("../split-progress.server");
    const { loadMyWeek } = await import("../my-week.server");
    const c = ctx(9); const db = c.supabase;
    const shown = async (date: string) => {
      const viewer = partForDate((await loadDailyInputs(db, c.userId, date)).split, date);
      const plan = (await loadTrainingSplit(c, date))!.week[new Date(`${date}T12:00:00Z`).getUTCDay() === 0 ? 6 : new Date(`${date}T12:00:00Z`).getUTCDay() - 1];
      const slot = (await loadMyWeek(c, date)).days.find((d) => d.date === date)!.slot;
      return [viewer && !viewer.rest ? viewer.part : null, plan && !plan.rest ? plan.part : null, slot.kind === "workout" && slot.status === "done" && slot.item?.kind === "split" ? slot.item.part : null];
    };
    // Upper Lower on Mon, Tue, Thu, Fri. Monday Upper, Tuesday Lower: Upper is next.
    const ul: PlanSetupInput = { ...work, split: "ul", days: [0, 1, 3, 4], today: "2026-12-21" };
    await savePlanSetupFor(c, ul);
    expect(await advanceSplitFor(db, c.userId, "2026-12-21")).toBe(true);
    expect(await advanceSplitFor(db, c.userId, "2026-12-22")).toBe(true);
    expect(await shown("2026-12-22")).toEqual(["Lower", "Lower", "Lower"]);
    // Five days, same split: Upper stays next (the first spot), and the workout before that spot is Upper, not what they did.
    await savePlanSetupFor(c, { ...ul, days: [0, 1, 2, 3, 4], today: "2026-12-22" });
    expect((await one(db.from("training_splits").select("split, position, last_done_on")))[0]).toEqual({ split: "ul", position: 0, last_done_on: "2026-12-22" });
    expect(await shown("2026-12-22")).toEqual(["Lower", "Lower", "Lower"]);
    // Another split the same day: still Lower today, and no second workout today.
    await savePlanSetupFor(c, { ...ul, split: "ppl", days: [0, 2, 4], today: "2026-12-22" });
    expect(await shown("2026-12-22")).toEqual(["Lower", "Lower", "Lower"]);
    expect(await advanceSplitFor(db, c.userId, "2026-12-22", { part: "Push" })).toBe(false);
    expect((await loadMyWeek(c, "2026-12-22")).next).toMatchObject({ date: "2026-12-23", item: { part: "Push" } });
    // The next day goes on from the new split.
    expect(await advanceSplitFor(db, c.userId, "2026-12-23")).toBe(true);
    expect(await shown("2026-12-23")).toEqual(["Push", "Push", "Push"]);
    expect(await one(db.from("split_workout_logs").select("local_date, split, part").order("local_date"))).toEqual([
      { local_date: "2026-12-21", split: "ul", part: "Upper" }, { local_date: "2026-12-22", split: "ul", part: "Lower" }, { local_date: "2026-12-23", split: "ppl", part: "Push" },
    ]);
  });

  it("a ready-made plan shows the week they are really on, with done days from the plan's own records", async () => {
    const { loadMyWeek } = await import("../my-week.server");
    const c = ctx(5);
    const run = (await one(c.supabase.from("user_plans").select("id")))[0]!.id as string;
    expect((await admin().from("user_plans").update({ current_week: 3, next_day: 2 }).eq("id", run)).error).toBeNull();
    expect((await admin().from("plan_workout_logs").insert({ user_plan_id: run, week: 3, day_number: 1, completed_at: "2027-01-05T12:00:00Z" })).error).toBeNull();
    // Thursday Jan 7: Tuesday's run is done, today is week 3 day 2, Saturday day 3.
    const week = await loadMyWeek(c, "2027-01-07");
    const shown = week.days.map((d) => (d.slot.kind === "rest" ? "rest" : `${d.slot.status}:${d.slot.item?.kind === "plan" ? `${d.slot.item.week}.${d.slot.item.day}` : ""}`));
    expect(shown).toEqual(["rest", "done:3.1", "rest", "today:3.2", "rest", "upcoming:3.3", "rest"]);
    expect(week).toMatchObject({ workouts: "plan", planGoal: "run", trainedToday: false, next: { date: "2027-01-07", item: { title: "Day 2 run", week: 3, day: 2 } } });
    // The last plan week is the last one that can be opened; back stops at the week they started.
    expect(week.limits).toEqual({ first: "2026-12-21", last: "2027-01-11" });
    const last = await loadMyWeek(c, "2027-01-07", "2027-01-11");
    expect(last.days.filter((d) => d.slot.kind === "workout").map((d) => (d.slot.kind === "workout" && d.slot.item?.kind === "plan" ? `${d.slot.item.week}.${d.slot.item.day}` : ""))).toEqual(["4.1", "4.2", "4.3"]);
    expect((await loadMyWeek(c, "2027-01-07", "2027-03-01")).weekStart).toBe("2027-01-11");
    // A past week: what really happened.
    const past = await loadMyWeek(c, "2027-01-07", "2026-12-28");
    expect(past.days.filter((d) => d.slot.kind === "workout").every((d) => d.slot.kind === "workout" && d.slot.status === "missed" && d.slot.movedTo === null)).toBe(true);
  });

  it("training days on a ready-made plan only reschedule: same plan, same week, same next day", async () => {
    const { loadMyWeek, reschedulePlanFor } = await import("../my-week.server");
    const c = ctx(5);
    const run = () => one(c.supabase.from("user_plans").select("id, plan_id, status, starts_on, started_at, current_week, next_day, paused_at, training_days"));
    const before = (await run())[0]!;
    const logs = await one(c.supabase.from("plan_workout_logs").select("*"));
    const answers = await one(c.supabase.from("plan_answers").select("workout_goal, experience, equipment, days"));
    // Two days a week instead of the plan's three: it takes longer, in the same order.
    await reschedulePlanFor(c, [3, 0, 3]);
    expect(await run()).toEqual([{ ...before, training_days: [0, 3] }]);
    expect(await one(c.supabase.from("plan_workout_logs").select("*"))).toEqual(logs);
    expect(await one(c.supabase.from("plan_answers").select("workout_goal, experience, equipment, days"))).toEqual(answers);
    expect(await one(c.supabase.from("training_splits").select("user_id"))).toEqual([]);
    const label = (w: Awaited<ReturnType<typeof loadMyWeek>>) => w.days.map((d) => (d.slot.kind === "rest" ? "rest" : `${d.slot.status}:${d.slot.item?.kind === "plan" ? `${d.slot.item.week}.${d.slot.item.day}` : ""}`));
    const week = await loadMyWeek(c, "2027-01-07");
    expect(week).toMatchObject({ workouts: "plan", plan: { userPlanId: before.id }, next: { date: "2027-01-07", item: { week: 3, day: 2 } }, answers: { days: [0, 3] } });
    expect(label(week)).toEqual(["missed:3.1", "done:3.1", "rest", "today:3.2", "rest", "rest", "rest"]);
    expect(label(await loadMyWeek(c, "2027-01-07", "2027-01-11"))).toEqual(["upcoming:3.3", "rest", "rest", "upcoming:4.1", "rest", "rest", "rest"]);
    // More days than the plan has a week: nothing skips ahead.
    await reschedulePlanFor(c, [0, 1, 2, 3, 4, 5, 6]);
    expect(await run()).toEqual([{ ...before, training_days: [0, 1, 2, 3, 4, 5, 6] }]);
    expect((await loadMyWeek(c, "2027-01-07")).next).toMatchObject({ date: "2027-01-07", item: { week: 3, day: 2 } });
    // Someone with no plan under way changes nothing.
    await expect(reschedulePlanFor(ctx(0), [0, 2])).rejects.toThrow();
    await reschedulePlanFor(c, [1, 3, 5]);
  });

  it("stop meals and stop workouts each leave the other part and the history", async () => {
    const { loadMyWeek, stopWorkoutsFor } = await import("../my-week.server");
    const { endMealPlan } = await import("../meal-plans/meal-plan-page.server");
    const c = ctx(1); const db = c.supabase;
    await endMealPlan(c, "classic-build");
    expect(await one(db.from("member_meal_plans").select("plan_slug"))).toEqual([]);
    expect(await one(db.from("training_splits").select("split"))).toEqual([{ split: "ul" }]);
    expect(await loadMyWeek(c, "2026-12-24")).toMatchObject({ workouts: "split", hasMeals: false });
    await stopWorkoutsFor(c);
    expect(await one(db.from("training_splits").select("split"))).toEqual([]);
    expect(await one(db.from("split_workout_logs").select("part"))).toEqual([{ part: "Glutes" }]);
    expect(await loadMyWeek(c, "2026-12-24")).toMatchObject({ workouts: null, hasMeals: false });
    // Stopping workouts ends a ready-made plan the way End plan does (kept, not deleted) and never touches meals.
    const p = ctx(5);
    await stopWorkoutsFor(p);
    expect(await one(p.supabase.from("user_plans").select("status"))).toEqual([{ status: "stopped" }]);
    expect(await one(p.supabase.from("plan_workout_logs").select("week, day_number"))).toEqual([{ week: 3, day_number: 1 }]);
    const m = ctx(2);
    await stopWorkoutsFor(m);
    expect(await one(m.supabase.from("member_meal_plans").select("plan_slug"))).toEqual([{ plan_slug: "veggie-protein" }]);
    expect(await loadMyWeek(m, today)).toMatchObject({ workouts: null, hasMeals: true });
  });
});
