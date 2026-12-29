// Server-only: keeps a quiz plan with an account, and starts it the first time the app is opened.
import { birthdayAge } from "@/lib/birthday";
import { getMealPlanContent } from "@/lib/meal-plans/content.server";
import { daysBetween } from "@/lib/meal-plans/plan-view";
import type { PlanAnswersRow } from "@/lib/meal-quiz";
import { setupMealAnswers, wantsMeals, wantsWorkouts } from "@/lib/plan-setup";
import { isUnder18 } from "@/lib/redesign-profile";
import { localDateIn } from "@/lib/streak-rules";
import { isSplitKey, splitLabel } from "@/lib/training-split";
import { buildSavedPlan } from "./quiz.server";
import type { QuizInput, QuizSaveResult, SavedCards } from "./quiz-types";
import { QUIZ_MAX_DAYS_BACK } from "./quiz-flow";
import type { Utm } from "./quiz-visitor";

/** An account that was made on the quiz but never got its plan can still finish within this time. */
const NEW_ACCOUNT_MS = 7 * 86_400_000;
export type SaveQuizPlanInput = { input: QuizInput; birthday?: string | undefined; timezone?: string | undefined; utm: Utm; replace: boolean };

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}
const validZone = (tz: string | null | undefined): tz is string => { try { return !!tz && !!new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { return false; } };
const parts = (iso: string) => { const [year = 0, month = 0, day = 0] = iso.split("-").map(Number); return { year, month, day }; };

/** Today's local date may be a day ahead of or behind the server's. */
export function quizDateAllowed(quizDate: string, now: Date = new Date()): boolean {
  const back = daysBetween(quizDate, now.toISOString().slice(0, 10));
  return back >= -1 && back <= QUIZ_MAX_DAYS_BACK + 1;
}

/** The member behind a token of the quiz's own sign-in; null when it isn't valid. */
export async function quizUser(token: string): Promise<string | null> {
  const { data, error } = await (await admin()).auth.getUser(token);
  return error ? null : data.user?.id ?? null;
}

/** Everything the normal sign-up sets for a new account, except what they pick in the app (username, privacy, photo, crew). */
async function finishAccount(userId: string, birthday: string, timezone: string | undefined): Promise<void> {
  const db = await admin();
  const { error } = await db.from("profiles").update({
    birthday, is_private: true, app_version: "new", new_version_enabled: true, signup_flow: "new", new_version_seen_at: new Date().toISOString(),
    ...(validZone(timezone) ? { timezone } : {}),
  }).eq("id", userId);
  if (error) throw new Error("Could not finish the account");
  const row = await db.from("quiz_signups").upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });
  if (row.error) throw new Error("Could not finish the account");
}

/** What a member already has that this plan would replace, by name. */
async function inTheWay(userId: string, workouts: boolean, meals: boolean): Promise<string[]> {
  const db = await admin();
  const [plan, split, meal] = await Promise.all([
    workouts ? db.from("user_plans").select("plans(name)").eq("user_id", userId).eq("status", "active").limit(1).maybeSingle() : null,
    workouts ? db.from("training_splits").select("split").eq("user_id", userId).maybeSingle() : null,
    meals ? db.from("member_meal_plans").select("plan_slug").eq("user_id", userId).maybeSingle() : null,
  ]);
  if (plan?.error || split?.error || meal?.error) throw new Error("Could not check the current plan");
  const names: string[] = [];
  if (plan?.data) names.push((plan.data.plans as unknown as { name: string } | null)?.name ?? "your workout plan");
  else if (split?.data) names.push(isSplitKey(split.data.split) ? splitLabel(split.data.split) : "your workouts");
  if (meal?.data) names.push(getMealPlanContent(meal.data.plan_slug)?.name ?? "your meal plan");
  return names;
}

function planAnswers(input: QuizInput, teen: boolean): Partial<PlanAnswersRow> {
  const a = wantsMeals(input.want) ? setupMealAnswers({ goal: input.goal, diet: input.diet!, avoid: input.avoid ?? [], dislikes: input.dislikes ?? [], rhythm: input.rhythm! }, teen) : null;
  return {
    ...(wantsWorkouts(input.want) ? { workout_goal: input.goal, experience: input.experience!, equipment: input.equipment!, days: new Set(input.days).size } : {}),
    ...(a ? { meal_goal: a.goal, diet: a.diet, allergies: a.allergies, restrictions: a.restrictions, dislikes: a.dislikes, meal_rhythm: a.rhythm } : {}),
  };
}

/**
 * Builds the week again from the answers and keeps it for this account. Nothing
 * starts here. Safe to call again: a plan still waiting is replaced, never added to.
 */
export async function saveQuizPlanFor(userId: string, x: SaveQuizPlanInput): Promise<QuizSaveResult> {
  if (!quizDateAllowed(x.input.today)) throw new Error("That quiz is too old");
  const db = await admin();
  const [profile, signup, auth] = await Promise.all([
    db.from("profiles").select("created_at, birthday, username, signup_flow, new_version_seen_at").eq("id", userId).maybeSingle(),
    db.from("quiz_signups").select("setup_done_at").eq("user_id", userId).maybeSingle(),
    db.auth.admin.getUserById(userId),
  ]);
  const p = profile.data;
  if (profile.error || !p || signup.error || auth.error) throw new Error("Could not load the account");
  const unfinished = !signup.data && auth.data.user?.user_metadata?.["signup"] === "quiz" && !p.signup_flow && !p.new_version_seen_at && !p.username
    && Date.now() - new Date(p.created_at).getTime() < NEW_ACCOUNT_MS;
  let birthday = p.birthday;
  if (unfinished) {
    birthday ??= x.birthday ?? null;
    if (!birthday) return { status: "birthday" };
    if (birthdayAge(parts(birthday), new Date()) < 13) throw new Error("You need to be at least 13");
    await finishAccount(userId, birthday, x.timezone);
  }
  const isNew = unfinished || (!!signup.data && !signup.data.setup_done_at);
  const teen = isUnder18(birthday);
  const built = await buildSavedPlan(x.input, teen);
  if (!built.workouts && !built.meals) throw new Error("There is no plan to save");
  if (!isNew && !x.replace) {
    const names = await inTheWay(userId, !!built.workouts, !!built.meals);
    if (names.length) return { status: "conflict", names };
  }
  const row = {
    quiz_date: x.input.today, seed: x.input.seed, utm: x.utm,
    answers: built.input, plan_answers: planAnswers(built.input, teen), workouts: built.workouts, meals: built.meals,
  } as never;
  const replaceWaiting = async () => {
    const r = await db.from("quiz_plans").update(row).eq("user_id", userId).is("started_at", null).select("id");
    if (r.error) throw new Error("Could not save the plan");
    return r.data.length > 0;
  };
  if (!(await replaceWaiting())) {
    const { error } = await db.from("quiz_plans").insert({ ...(row as object), user_id: userId } as never);
    // Two saves at once: the other one made the row.
    if (error && !(error.code === "23505" && (await replaceWaiting()))) throw new Error("Could not save the plan");
  }
  const w = built.week.workouts;
  const day = built.week.meals?.days[0];
  const meal = day?.meals[0];
  const cards: SavedCards = {
    workout: w ? { name: w.days[0]!.title, photo: w.photo } : null,
    meal: day && meal ? { when: (day.sittings?.[0]?.name ?? meal.slot).toLowerCase(), name: meal.name, photo: meal.photo } : null,
  };
  return { status: "saved", ageNote: built.changedForAge, newAccount: isNew, cards };
}

export type QuizOpen = { started: boolean; utm: Utm; setup: { firstName: string; adult: boolean; username: string | null; privacyChosen: boolean } | null };
/** The signed-in app was opened: starts what is waiting (once, in one transaction) and says which first steps are left. */
export async function openQuizPlanFor(userId: string, timezone: string | undefined): Promise<QuizOpen> {
  const db = await admin();
  const [profile, waiting] = await Promise.all([
    db.from("profiles").select("name, birthday, username, privacy_chosen_at, timezone").eq("id", userId).maybeSingle(),
    db.from("quiz_plans").select("utm").eq("user_id", userId).is("started_at", null).maybeSingle(),
  ]);
  const p = profile.data;
  if (profile.error || !p || waiting.error) throw new Error("Could not open your plan");
  const today = localDateIn(validZone(timezone) ? timezone : p.timezone || "UTC");
  const { data: started, error } = await db.rpc("start_quiz_plan", { _user_id: userId, _today: today });
  if (error) { console.error("[quiz] start failed", error.message); throw new Error("Could not start your plan"); }
  const { data: signup, error: signupError } = await db.from("quiz_signups").select("setup_done_at").eq("user_id", userId).maybeSingle();
  if (signupError) throw new Error("Could not open your plan");
  return {
    started: started === true, utm: (waiting.data?.utm ?? {}) as Utm,
    setup: signup && !signup.setup_done_at
      ? { firstName: p.name.trim(), adult: !isUnder18(p.birthday), username: p.username, privacyChosen: !!p.privacy_chosen_at } : null,
  };
}

export async function finishQuizSetupFor(userId: string): Promise<void> {
  const { error } = await (await admin()).from("quiz_signups").update({ setup_done_at: new Date().toISOString() }).eq("user_id", userId).is("setup_done_at", null);
  if (error) throw new Error("Could not finish setting up your account");
}
