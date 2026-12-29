import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildDailyWorkout, dailyMain, dailyWarmup, dailyWorkoutSeed, pickDailyFocus } from "../daily-workout";
import { loadDailyInputs, loadMatchLibrary } from "../daily-workout.server";
import { loadMealPlanPage, startMealPlan } from "../meal-plans/meal-plan-page.server";
import { getMealPlanContent } from "../meal-plans/content.server";
import { addDays, buildGroceryList, dayEntries, planDate, planToday } from "../meal-plans/plan-view";
import { loadMyWeek } from "../my-week.server";
import { savePlanSetupFor } from "../plan-setup.server";
import { SLOT_LABEL } from "../plan-setup-flow";
import { dislikedIn } from "../quiz/food-match";
import { builtDose } from "../quiz/quiz-dose";
import { finishQuizSetupFor, openQuizPlanFor, quizDateAllowed, saveQuizPlanFor } from "../quiz/quiz-save.server";
import { buildQuizWeek } from "../quiz/quiz.server";
import type { QuizInput, QuizMeals, QuizWorkouts } from "../quiz/quiz-types";
import { advanceSplitFor } from "../split-progress.server";
import { loadMealTile } from "../today-meal.server";
import { trialOver, trialStart } from "../trial";
import { loadWidgetInputs } from "../widget.server";
import type { MatchExercise } from "../workout-match";

const base = "http://127.0.0.1:8001";
const key = () => process.env["SUPABASE_SERVICE_ROLE_KEY"]!;
const admin = createClient(base, process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "none", { auth: { persistSession: false, autoRefreshToken: false } });
const made: string[] = [];
type Account = { userId: string; supabase: SupabaseClient; email: string };
async function account(opts: { quiz?: boolean; birthday?: string } = {}): Promise<Account> {
  const email = `quiz-save-${randomUUID()}@example.com`, password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: "Maya", ...(opts.quiz ? { signup: "quiz" } : {}) } });
  if (error) throw error;
  made.push(data.user.id);
  if (opts.birthday) await admin.from("profiles").update({ birthday: opts.birthday }).eq("id", data.user.id);
  const c = createClient(base, key(), { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await c.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  // The test key is the service one, so the member's own token must be the one that counts.
  const supabase = createClient(base, key(), { global: { headers: { Authorization: `Bearer ${s.data.session.access_token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  return { userId: data.user.id, supabase, email };
}
const now = new Date();
const today = now.toISOString().slice(0, 10);
const yearsAgo = (n: number) => `${now.getUTCFullYear() - n}-01-01`;
const built: QuizInput = { want: "both", goal: "muscle", seed: "test-seed-0001", today, experience: "regular", equipment: ["gym"], days: [0, 2, 4], diet: "classic", avoid: ["None"], dislikes: ["Peppers"], rhythm: "2-meals" };
const ready: QuizInput = { ...built, goal: "beginner", experience: "new", equipment: ["none"], rhythm: "3-meals", dislikes: [] };
/** Oats can't always be swapped here, so some dishes stay with their tag. */
const tagged: QuizInput = { ...built, goal: "fat_loss", equipment: ["dumbbells", "band"], days: [1, 3, 5, 6], dislikes: ["Oats", "Salmon", "Avocado"], rhythm: "3-meals-snacks" };
const save = (a: Account, input: QuizInput, more: object = {}) => saveQuizPlanFor(a.userId, { input, utm: { utm_source: "ig" }, replace: false, timezone: "UTC", ...more });
const start = async (a: Account, day: string) => { const r = await admin.rpc("start_quiz_plan", { _user_id: a.userId, _today: day }); expect(r.error).toBeNull(); return r.data as boolean; };
const rows = async (table: string, a: Account, cols = "*") => { const r = await admin.from(table).select(cols).eq("user_id", a.userId); expect(r.error).toBeNull(); return (r.data ?? []) as unknown as Record<string, unknown>[]; };
const shownWorkouts = (w: QuizWorkouts) => w.days.map((d) => ({ title: d.title, moves: d.groups.flatMap((g) => g.items.map((e) => `${e.id} ${e.dose}`)) }));
const shownMeals = (m: QuizMeals) => m.days.map((d) => d.meals.map((x, i) => ({ at: d.sittings ? d.sittings.find((s) => s.items.includes(i))!.name : x.slot, name: x.name })));
// Any week will do; this one starts on a Monday.
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => addDays("2027-03-01", i));

describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("A plan saved from the quiz", () => {
  let library: MatchExercise[] = [];
  beforeAll(async () => { library = await loadMatchLibrary(admin); });
  afterAll(async () => { for (const id of made) await admin.auth.admin.deleteUser(id); }, 120_000);

  it("new account: set up like a normal one, private, with a waiting plan and nothing started", async () => {
    const a = await account({ quiz: true });
    // The birthday is asked for when it never arrived, and nothing is saved until then.
    expect(await save(a, built)).toEqual({ status: "birthday" });
    expect(await rows("quiz_plans", a)).toEqual([]);
    const r = await save(a, built, { birthday: yearsAgo(30) });
    expect(r).toMatchObject({ status: "saved", ageNote: false, newAccount: true, cards: { meal: { when: "lunch" } } });
    const { data: p } = await admin.from("profiles").select("name, birthday, is_private, app_version, new_version_enabled, signup_flow, new_version_seen_at, timezone, username, privacy_chosen_at").eq("id", a.userId).single();
    expect(p).toMatchObject({ name: "Maya", birthday: yearsAgo(30), is_private: true, app_version: "new", new_version_enabled: true, signup_flow: "new", timezone: "UTC", username: null, privacy_chosen_at: null });
    expect(p!.new_version_seen_at).not.toBeNull();
    for (const t of ["user_plans", "training_splits", "member_meal_plans", "plan_answers", "match_setups", "subscriptions"]) expect(await rows(t, a), t).toEqual([]);
    expect(await rows("quiz_signups", a)).toMatchObject([{ app_opened_at: null, setup_done_at: null }]);
    // Again (a lost reply, or a second quiz before opening the app): still one, the latest.
    expect(await save(a, ready)).toMatchObject({ status: "saved", newAccount: true });
    expect(await rows("quiz_plans", a, "started_at, answers")).toMatchObject([{ started_at: null, answers: { goal: "beginner" } }]);
  }, 60_000);

  it("an existing account that logs in does not get the new-account free-week line", async () => {
    const a = await account();
    expect(await save(a, built)).toMatchObject({ status: "saved", newAccount: false });
    expect(await rows("quiz_signups", a)).toEqual([]);
  }, 60_000);

  it("only the owner can read it, and nobody can write it or the trial start from the browser", async () => {
    const a = await account({ quiz: true }), b = await account();
    await save(a, built, { birthday: yearsAgo(30) });
    const read = (x: Account, t: string) => x.supabase.from(t).select("user_id").eq("user_id", a.userId).then((r) => r.data);
    for (const t of ["quiz_plans", "quiz_signups"]) { expect(await read(a, t)).toHaveLength(1); expect(await read(b, t)).toEqual([]); }
    const before = [await rows("quiz_plans", a), await rows("quiz_signups", a)];
    for (const who of [a, b]) {
      expect((await who.supabase.from("quiz_plans").insert({ user_id: who.userId, quiz_date: today, seed: "x", answers: {}, plan_answers: {}, workouts: {} })).error).not.toBeNull();
      expect((await who.supabase.from("quiz_plans").update({ seed: "x" }).eq("user_id", a.userId)).error).not.toBeNull();
      expect((await who.supabase.from("quiz_plans").delete().eq("user_id", a.userId)).error).not.toBeNull();
      expect((await who.supabase.from("quiz_signups").upsert({ user_id: who.userId, app_opened_at: "2099-01-01T00:00:00Z" })).error).not.toBeNull();
      expect((await who.supabase.from("quiz_signups").update({ app_opened_at: "2099-01-01T00:00:00Z" }).eq("user_id", a.userId)).error).not.toBeNull();
      expect((await who.supabase.rpc("start_quiz_plan", { _user_id: a.userId, _today: today })).error).not.toBeNull();
    }
    expect([await rows("quiz_plans", a), await rows("quiz_signups", a)]).toEqual(before);
  }, 60_000);

  it("opening twice at once starts it once, sets the trial start once, and says which steps are left", async () => {
    const a = await account({ quiz: true });
    await save(a, built, { birthday: yearsAgo(30) });
    const opened = await Promise.all([openQuizPlanFor(a.userId, "UTC"), openQuizPlanFor(a.userId, "UTC"), openQuizPlanFor(a.userId, "UTC")]);
    expect(opened.filter((o) => o.started)).toHaveLength(1);
    expect(opened[0]!.setup).toEqual({ firstName: "Maya", adult: true, username: null, privacyChosen: false });
    const [signup] = await rows("quiz_signups", a);
    expect(await rows("training_splits", a)).toHaveLength(1);
    expect(await rows("quiz_plans", a)).toHaveLength(1);
    expect(await rows("plan_answers", a)).toMatchObject([{ workout_goal: "muscle", experience: "regular", equipment: ["gym"], days: 3, meal_goal: "build-muscle", diet: "classic", allergies: [], dislikes: ["Peppers"], meal_rhythm: "2-meals" }]);
    expect((await openQuizPlanFor(a.userId, "UTC")).started).toBe(false);
    expect((await rows("quiz_signups", a))[0]!["app_opened_at"]).toBe(signup!["app_opened_at"]);
    await finishQuizSetupFor(a.userId);
    expect((await openQuizPlanFor(a.userId, "UTC")).setup).toBeNull();
    // The widget works the 7 days out the same way.
    const old = new Date(Date.now() - 8 * 86_400_000).toISOString();
    await admin.from("profiles").update({ created_at: old }).eq("id", a.userId);
    expect((await loadWidgetInputs(admin, a.userId, null)).membershipLapsed).toBe(false);
    await admin.from("quiz_signups").update({ app_opened_at: old }).eq("user_id", a.userId);
    expect((await loadWidgetInputs(admin, a.userId, null)).membershipLapsed).toBe(true);
    await admin.from("subscriptions").insert({ user_id: a.userId, is_active: true, expires_at: "2099-01-01T00:00:00Z" });
    expect((await loadWidgetInputs(admin, a.userId, null)).membershipLapsed).toBe(false);
  }, 60_000);

  it("a member who never took the quiz keeps the trial and the day they had", async () => {
    const a = await account();
    expect(await openQuizPlanFor(a.userId, "UTC")).toEqual({ started: false, utm: {}, setup: null });
    const [signup] = await rows("quiz_signups", a);
    expect(signup).toBeUndefined();
    const created = Date.now() - 8 * 86_400_000;
    expect(trialOver(trialStart(created, signup as never, Date.now()), Date.now())).toBe(true);
  });

  it("built week and meals: the app shows what the quiz showed, whatever weekday it is first opened", async () => {
    const a = await account({ birthday: yearsAgo(30) });
    for (const [input, checkTags] of [[built, false], [tagged, true]] as const) {
      const quiz = await buildQuizWeek(input);
      const workouts = shownWorkouts(quiz.workouts!), meals = shownMeals(quiz.meals!);
      expect(quiz.meals!.days.some((d) => d.meals.some((m) => m.contains))).toBe(checkTags);
      for (const first of WEEKDAYS) {
        await admin.from("split_workout_logs").delete().eq("user_id", a.userId);
        expect((await save(a, input, { replace: true })).status).toBe("saved");
        expect(await start(a, first)).toBe(true);
        const trained: { title: string; moves: string[] }[] = [];
        for (let i = 0; i < 7; i++) {
          const date = addDays(first, i);
          const tile = await loadMealTile(a, date);
          expect(tile!.meals.map((m) => ({ at: SLOT_LABEL[m.sitting ?? m.slot], name: m.label })), `${first} day ${i + 1}`).toEqual(meals[i]);
          const inputs = await loadDailyInputs(a.supabase, a.userId, date);
          const seed = dailyWorkoutSeed(a.userId, date);
          const pick = pickDailyFocus({ ...inputs, localDate: date, seed });
          if (pick.source !== "split") { expect(pick.source).toBe("split-rest"); continue; }
          // Your week names and marks today the same way.
          const week = await loadMyWeek(a, date);
          const slot = week.days.find((d) => d.date === date)!.slot;
          expect(slot.kind === "workout" && slot.item?.kind === "split" && slot.item.stored).toEqual(pick.split.stored);
          const daily = buildDailyWorkout({ setup: inputs.setup, focus: pick.focus, library, localDate: date, seed, split: pick.split })!;
          trained.push({ title: daily.title, moves: [...dailyWarmup(daily.workout), ...dailyMain(daily.workout)].map((m) => `${m.exerciseId} ${builtDose(m.dose)}`) });
          expect(await advanceSplitFor(a.supabase, a.userId, date, { part: pick.split.part, minutes: 45 })).toBe(true);
        }
        expect(trained, first).toEqual(workouts);
        // From the second round on the app builds its own.
        for (let i = 7; i < 14; i++) {
          const inputs = await loadDailyInputs(a.supabase, a.userId, addDays(first, i));
          const pick = pickDailyFocus({ ...inputs, localDate: addDays(first, i), seed: 1 });
          if (pick.source === "split") expect(pick.split.stored).toBeUndefined();
        }
      }
    }
  }, 240_000);

  it("a missed workout waits, and changing days, equipment or goal ends the saved ones", async () => {
    const a = await account({ birthday: yearsAgo(30) });
    await save(a, built); await start(a, "2027-03-01");
    const stored = async (date: string) => { const i = await loadDailyInputs(a.supabase, a.userId, date); const p = pickDailyFocus({ ...i, localDate: date, seed: 1 }); return p.source === "split" ? p.split.stored?.signature ?? null : "rest"; };
    const [monday, wednesday] = [await stored("2027-03-01"), await stored("2027-03-03")];
    expect(monday).not.toBeNull();
    expect(wednesday).toBe(monday);
    await admin.from("match_setups").update({ equipment: ["dumbbells"] }).eq("user_id", a.userId);
    expect(await stored("2027-03-01")).toBeNull();
    await admin.from("match_setups").update({ equipment: ["gym"], goal: "strength" }).eq("user_id", a.userId);
    expect(await stored("2027-03-01")).toBeNull();
    await admin.from("match_setups").update({ goal: "muscle" }).eq("user_id", a.userId);
    expect(await stored("2027-03-01")).toBe(monday);
    await savePlanSetupFor(a, { want: "work", goal: "muscle", experience: "regular", equipment: ["gym"], days: [0, 1, 4], split: "full", today: "2027-03-01" });
    expect(await stored("2027-03-01")).toBeNull();
  }, 60_000);

  it("ready-made plan: a fresh run of the plan shown, from the first workout, on their days", async () => {
    const a = await account({ birthday: yearsAgo(30) });
    const quiz = await buildQuizWeek(ready);
    const s = quiz.workouts!.save;
    if (s.kind !== "plan") throw new Error("expected a ready-made plan");
    const { data: plan } = await admin.from("plans").select("id, plan_days(day_number, week_number, title, moves)").eq("slug", s.planSlug).single();
    // An older run of the same plan, part way through.
    await admin.from("user_plans").insert({ user_id: a.userId, plan_id: plan!.id, status: "stopped", current_week: 2, next_day: 2 });
    await save(a, ready);
    for (const first of WEEKDAYS) {
      if (first !== WEEKDAYS[0]) await save(a, ready, { replace: true });
      await start(a, first);
      const runs = (await rows("user_plans", a)).filter((r) => r["status"] === "active");
      expect(runs).toMatchObject([{ plan_id: plan!.id, current_week: 1, next_day: 1, starts_on: first, training_days: [0, 2, 4] }]);
      const week = await loadMyWeek(a, first);
      expect(week.plan?.slug).toBe(s.planSlug);
      const meals = shownMeals(quiz.meals!);
      for (let i = 0; i < 7; i++) expect((await loadMealTile(a, addDays(first, i)))!.meals.map((m) => ({ at: SLOT_LABEL[m.sitting ?? m.slot], name: m.label }))).toEqual(meals[i]);
    }
    expect(s.days.map((d) => d.exerciseIds)).toEqual(s.days.map((d) => ((plan!.plan_days as { day_number: number; week_number: number | null; moves: { exercise_id: string }[] }[]).find((x) => x.day_number === d.dayNumber && (x.week_number ?? 1) === 1)!.moves).map((m) => m.exercise_id)));
  }, 120_000);

  it("all four weeks: disliked foods stay out where another dish fits, meals stay grouped, groceries and dates follow", async () => {
    const a = await account({ birthday: yearsAgo(30) });
    await save(a, built); await start(a, "2027-03-04"); // a Thursday
    const page = (await loadMealPlanPage(a, "classic-build"))!;
    const catalog = getMealPlanContent("classic-build")!;
    const recipes = new Map(page.plan.recipes.map((r) => [r.slug, r]));
    const count = (p: typeof page.plan) => p.entries.filter((e) => e.recipe_slug && dislikedIn(recipes.get(e.recipe_slug)!, ["Peppers"]).length).length;
    expect(count(catalog)).toBeGreaterThan(10);
    expect(count(page.plan)).toBeLessThan(4);
    for (let i = 0; i < 28; i++) {
      const date = addDays("2027-03-04", i);
      const at = planToday("2027-03-04", date);
      expect(at.week).toBe(Math.floor(i / 7) + 1);
      expect(planDate("2027-03-04", "2027-03-04", at.week, at.day)).toBe(date);
      const entries = dayEntries(page.plan, at.week, at.day);
      expect(entries).toHaveLength(5);
      expect([...new Set(entries.map((e) => e.sitting))]).toEqual(["lunch", "dinner"]);
      expect(new Set(entries.map((e) => e.slot)).size).toBe(5);
    }
    const cooked = new Set(dayEntries(page.plan, 1, 4).map((e) => e.recipe_slug));
    expect(cooked.size).toBeGreaterThan(3);
    expect(JSON.stringify(buildGroceryList(page.plan, 1).sections)).not.toMatch(/bell pepper/i);
    expect((await loadWidgetInputs(admin, a.userId, null, new Date("2027-03-04T12:00:00Z"))).meal).toMatchObject({ total: 5, next: { sitting: "lunch" } });
    // Starting any plan the normal way afterwards, this one included, is the app's own again.
    await startMealPlan(a, "classic-build", "2027-03-01");
    expect((await loadMealPlanPage(a, "classic-build"))!.plan).toEqual(catalog);
  }, 60_000);

  it("the in-app setup with other meal answers takes the saved dishes off, the same answers keep them", async () => {
    const a = await account({ birthday: yearsAgo(30) });
    await save(a, { ...built, want: "meals" }); await start(a, "2027-03-04");
    const again = (rhythm: string) => savePlanSetupFor(a, { want: "meals", goal: "muscle", diet: "classic", avoid: ["None"], dislikes: ["Peppers"], rhythm, today: "2027-03-05" });
    await again("2-meals");
    expect(await rows("member_meal_plans", a)).toMatchObject([{ started_on: "2027-03-04" }]);
    await again("3-meals-snacks");
    expect((await rows("member_meal_plans", a))[0]!["started_on"]).toBe("2027-03-01");
  }, 60_000);

  it("ages: 15 and 17 stay private without Lose fat, 18 keeps it, and under 13 is refused", async () => {
    const lose: QuizInput = { ...built, goal: "fat_loss" };
    for (const [age, teen] of [[15, true], [17, true], [18, false]] as const) {
      const a = await account({ quiz: true });
      const birthday = `${now.getUTCFullYear() - age}-${today.slice(5)}`;
      const r = await save(a, lose, { birthday });
      expect(r).toMatchObject({ status: "saved", ageNote: teen });
      const [q] = await rows("quiz_plans", a);
      expect((q!["answers"] as QuizInput).goal).toBe(teen ? "beginner" : "fat_loss");
      expect(q!["answers"]).toMatchObject({ days: lose.days, equipment: lose.equipment, dislikes: lose.dislikes, rhythm: lose.rhythm });
      expect(q!["plan_answers"]).toMatchObject({ meal_goal: teen ? "eat-healthier" : "lose-fat" });
      const o = await openQuizPlanFor(a.userId, "UTC");
      expect(o).toMatchObject({ started: true, setup: { adult: !teen } });
      expect((await admin.from("profiles").select("is_private").eq("id", a.userId).single()).data!.is_private).toBe(true);
    }
    const teen = await account({ birthday: yearsAgo(16) });
    // An existing member under 18: the same rule, and their profile is left alone.
    const profile = async () => (await admin.from("profiles").select("*").eq("id", teen.userId).single()).data;
    const before = await profile();
    expect(await save(teen, { ...lose, want: "meals" }, { birthday: yearsAgo(40) })).toMatchObject({ status: "saved", ageNote: true });
    expect(await profile()).toEqual(before);
    expect(await rows("quiz_signups", teen)).toEqual([]);
    const child = await account({ quiz: true });
    await expect(save(child, built, { birthday: yearsAgo(11) })).rejects.toThrow();
    expect(await rows("quiz_plans", child)).toEqual([]);
  }, 120_000);

  it("existing members: no plan saves straight away; with one it asks first, keeps it on no, replaces it on open", async () => {
    const a = await account({ birthday: yearsAgo(30) });
    expect((await save(a, built)).status).toBe("saved");
    expect(await openQuizPlanFor(a.userId, "UTC")).toMatchObject({ started: true, setup: null, utm: { utm_source: "ig" } });
    expect(await save(a, tagged)).toEqual({ status: "conflict", names: ["Full Body", "Classic Build"] });
    expect(await save(a, { ...tagged, want: "meals" })).toEqual({ status: "conflict", names: ["Classic Build"] });
    const b = await account({ birthday: yearsAgo(30) });
    const { data: plan } = await admin.from("plans").select("id, name").eq("is_published", true).limit(1).single();
    await admin.from("user_plans").insert({ user_id: b.userId, plan_id: plan!.id, current_week: 2 });
    const before = await rows("user_plans", b);
    expect(await save(b, built)).toEqual({ status: "conflict", names: [plan!.name] });
    expect([await rows("quiz_plans", b), await rows("user_plans", b)]).toEqual([[], before]);
    // Replacing waits too: their plan runs until the app is opened, then stops with its progress kept.
    expect((await save(b, built, { replace: true })).status).toBe("saved");
    expect(await rows("user_plans", b)).toEqual(before);
    await openQuizPlanFor(b.userId, "UTC");
    expect(await rows("user_plans", b, "status, current_week")).toEqual([{ status: "stopped", current_week: 2 }]);
    expect(await rows("quiz_signups", b)).toEqual([]);
  }, 60_000);

  it("saving fails once, then works, on the same account; a quiz older than 30 days is refused", async () => {
    const a = await account({ quiz: true });
    await expect(save(a, { ...built, today: "2026-01-01" }, { birthday: yearsAgo(30) })).rejects.toThrow();
    expect(await rows("quiz_plans", a)).toEqual([]);
    expect((await save(a, { ...built, today: addDays(today, -30) }, { birthday: yearsAgo(30) })).status).toBe("saved");
    expect(await rows("quiz_plans", a)).toHaveLength(1);
    expect([0, -1, -30, -33, 2].map((n) => quizDateAllowed(addDays(today, n)))).toEqual([true, true, true, false, false]);
  }, 60_000);

  it("deleting the account deletes the plan", async () => {
    const a = await account({ quiz: true });
    await save(a, built, { birthday: yearsAgo(30) });
    await admin.auth.admin.deleteUser(a.userId);
    for (const t of ["quiz_plans", "quiz_signups"]) expect(await rows(t, a)).toEqual([]);
  }, 60_000);
});
