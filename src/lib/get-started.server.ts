import type { SupabaseClient } from "@supabase/supabase-js";
import { matchPlans, type QuizPlan } from "./plan-quiz";
import { parseSavedQuiz } from "./plan-quiz-saved";
import { carriedMealGoal, matchMealPlans } from "./meal-quiz";
import { loadMealPlans, loadPlanAnswers } from "./plan-answers.server";
import { GET_STARTED_ROWS, getStartedView, mealProgress, workoutProgress, type GetStartedRowKey, type GetStartedView } from "./get-started";
import { isSplitKey, splitLabel } from "./training-split";
import type { PlanGoal } from "./workout-plans";

type Ctx = { supabase: SupabaseClient; userId: string };

/** The Get started card for the caller, or none (not a new-signup account, hidden, finished). */
export async function loadGetStarted(ctx: Ctx, mealsOn: boolean): Promise<GetStartedView> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: profile, error: pErr } = await supabaseAdmin.from("profiles").select("signup_flow,app_version,plan_quiz").eq("id", ctx.userId).maybeSingle();
  if (pErr) throw new Error("Could not load Get started");
  if (!profile || profile.signup_flow !== "new" || profile.app_version !== "new") return { kind: "none" };

  const [stateRes, runsRes, mealRes, answers, splitRes] = await Promise.all([
    ctx.supabase.from("get_started").select("*").eq("user_id", ctx.userId).maybeSingle(),
    ctx.supabase.from("user_plans").select("status,current_week,created_at,plans(slug,name,weeks)").eq("user_id", ctx.userId).order("created_at", { ascending: false }),
    ctx.supabase.from("member_meal_plans").select("plan_slug").eq("user_id", ctx.userId).maybeSingle(),
    loadPlanAnswers(ctx),
    ctx.supabase.from("training_splits").select("split, days").eq("user_id", ctx.userId).maybeSingle(),
  ]);
  // A split from the plan setup counts as their workout plan (a failed read just leaves the row as it was).
  const splitRow = splitRes.error ? null : splitRes.data;
  const split = splitRow && isSplitKey(splitRow.split) ? { label: splitLabel(splitRow.split), days: ((splitRow.days as number[] | null) ?? []).length } : null;
  if (stateRes.error || runsRes.error || mealRes.error) throw new Error("Could not load Get started");
  type Run = { status: string; current_week: number; plans: { slug: string; name: string; weeks: number } | null };
  const runs = ((runsRes.data ?? []) as unknown as Run[]).filter((r) => r.plans);
  const run = runs.find((r) => r.status === "active") ?? runs[0] ?? null;

  let state = stateRes.data;
  if (!state) {
    // First appearance freezes the row set (a future Follow row is added only here).
    const { data, error } = await ctx.supabase.from("get_started")
      .upsert({ user_id: ctx.userId, rows: GET_STARTED_ROWS, prior_plan: runs.length > 0, prior_meal_plan: Boolean(mealRes.data) }, { onConflict: "user_id", ignoreDuplicates: true })
      .select("*").maybeSingle();
    if (error) throw new Error("Could not load Get started");
    state = data ?? (await ctx.supabase.from("get_started").select("*").eq("user_id", ctx.userId).single()).data;
    if (!state) throw new Error("Could not load Get started");
  }
  if (state.hidden_at) return { kind: "none" };

  const a = answers.answers;
  const wp = workoutProgress(a);
  let workoutMatch: { name: string; search: Record<string, string | number> } | null = null;
  const saved = parseSavedQuiz(profile.plan_quiz);
  if (!run && saved) {
    const { data: plans } = await ctx.supabase.from("plans").select("slug,name,goal,level,days_per_week,equipment_key,gear_short").eq("is_published", true).order("sort_order");
    const catalog = (plans ?? []).map((p) => ({ slug: p.slug, name: p.name, goal: p.goal, level: p.level, daysPerWeek: p.days_per_week, equipmentKey: p.equipment_key, gearShort: p.gear_short })) as unknown as (QuizPlan & { name: string })[];
    const m = matchPlans(catalog, saved.answers, null);
    if (m) workoutMatch = { name: m.best.plan.name, search: { goal: saved.answers.goal, exp: saved.answers.experience, gear: saved.answers.equipment.join(","), days: saved.answers.days, step: 5 } };
  }

  const carried = carriedMealGoal(a.workout_goal as PlanGoal | null, answers.teen);
  const mp = mealProgress(a, carried);
  const mealNext = carried ? { ...mp.next, trainingGoal: a.workout_goal ?? "" } : mp.next;
  let mealPlan: { slug: string; name: string } | null = null;
  let mealMatch: { name: string } | null = null;
  if (mealsOn && (mealRes.data || mp.complete)) {
    const mealPlans = await loadMealPlans(ctx);
    if (mealRes.data) mealPlan = { slug: mealRes.data.plan_slug, name: mealPlans.find((p) => p.slug === mealRes.data!.plan_slug)?.name ?? "Your meal plan" };
    else {
      const m = matchMealPlans(mealPlans, { goal: (carried ?? a.meal_goal ?? undefined) as never, diet: a.diet ?? "", allergies: a.allergies ?? [], restrictions: a.restrictions ?? [], dislikes: a.dislikes ?? [], rhythm: a.meal_rhythm ?? undefined });
      if (m) mealMatch = { name: m.best.plan.name };
    }
  }

  return getStartedView({
    rows: state.rows as GetStartedRowKey[],
    mealsOn,
    workout: { plan: run?.plans ? { slug: run.plans.slug, name: run.plans.name, week: run.current_week, weeks: run.plans.weeks, active: run.status === "active" } : null, split, priorPlan: state.prior_plan, match: workoutMatch, answered: wp.answered, next: wp.next },
    meal: { plan: mealPlan, priorPlan: state.prior_meal_plan, match: mealMatch, answered: mp.answered, total: mp.total, next: mealNext },
    howDone: Boolean(state.how_it_works_done_at),
    hidden: false,
    allDoneShown: Boolean(state.all_done_shown_at),
  });
}

export type GetStartedAction = "how-done" | "hide" | "unhide" | "all-done-shown";
export async function updateGetStarted(ctx: Ctx, action: GetStartedAction) {
  const now = new Date().toISOString();
  const patch = action === "how-done" ? { how_it_works_done_at: now } : action === "hide" ? { hidden_at: now } : action === "unhide" ? { hidden_at: null } : { all_done_shown_at: now };
  let q = ctx.supabase.from("get_started").update(patch).eq("user_id", ctx.userId);
  if (action === "how-done") q = q.is("how_it_works_done_at", null);
  if (action === "all-done-shown") q = q.is("all_done_shown_at", null);
  const { error } = await q;
  if (error) throw new Error("Could not save that");
  return { ok: true };
}
