/**
 * Preview-only sample of the plan setup (/plan-setup-demo): where it may run,
 * its URL options, and a made-up save reply and crews so it needs no account.
 */
import { previewOverrideAllowed } from "@/lib/app-version";
import type { MealSlot } from "@/lib/meal-plans/types";
import { chosenSplit, dietLabel, dietPlates, rhythmSlots, setupWant, type SetupAnswers, type SetupOptions, type SetupSaveInput } from "@/lib/plan-setup-flow";
import { isSplitGoal, setupEquipment, setupEquipmentText, wantsMeals, wantsWorkouts } from "@/lib/plan-setup";
import type { PlanSetupResult } from "@/lib/plan-setup.server";
import type { SignupCrew } from "@/lib/signup-crews";
import { splitLabel, splitWeekView, splitWeekday, trainingOrder } from "@/lib/training-split";
import type { PlanGoal } from "@/lib/workout-plans";

/** Only on Lovable preview hosts and local dev: never the live site, the custom domain or the phone app. */
export function planSetupDemoAllowed(hostname: string, native: boolean): boolean {
  if (native) return false;
  const host = hostname.toLowerCase();
  if (host === "pactara.lovable.app" || host === "pactara.app" || host.endsWith(".pactara.app")) return false;
  return previewOverrideAllowed(host);
}

export type DemoOptions = {
  teen: boolean; invited: boolean; safe: boolean; fail: boolean;
  /** The last screen's week takes a few seconds (?slow=1) or doesn't load at all (?weekfail=1). */
  slow: boolean; weekFail: boolean;
};
export function parseDemoOptions(search: string): DemoOptions {
  const q = new URLSearchParams(search);
  return { teen: q.get("teen") === "1", invited: q.get("invited") === "1", safe: q.get("safe") !== "0", fail: q.get("fail") === "1", slow: q.get("slow") === "1", weekFail: q.get("weekfail") === "1" };
}

const DEMO_PLAN: Partial<Record<PlanGoal, { slug: string; name: string; days: { title: string; minutes: string }[] }>> = {
  beginner: { slug: "sample-get-moving", name: "Get Moving", days: [{ title: "Easy Full Body", minutes: "20 min" }, { title: "Walk and Stretch", minutes: "25 min" }, { title: "Light Strength", minutes: "20 min" }] },
  run: { slug: "sample-first-5k", name: "Your First 5K", days: [{ title: "Run and Walk", minutes: "25 min" }, { title: "Easy Run", minutes: "20 min" }, { title: "Longer Run", minutes: "30 min" }] },
  mobility: { slug: "sample-mobility", name: "Mobility and Core", days: [{ title: "Hips and Back", minutes: "15 min" }, { title: "Core Basics", minutes: "15 min" }, { title: "Full Body Flow", minutes: "20 min" }] },
};
const PLATE_MEAL: Record<string, string> = {
  p_oats: "Berry overnight oats", p_flex: "Chicken and veg bowl", p_snack: "Fruit and seeds", p_classic: "Salmon, rice and greens", p_veg: "Veggie grain bowl",
  p_keto: "Eggs and avocado", p_low: "Chicken salad", p_paleo: "Steak and sweet potato", p_pesc: "Seared tuna bowl", p_vegan: "Tofu power bowl",
};

/** The answers behind what would have been sent to the save. */
export function demoAnswers(i: SetupSaveInput): SetupAnswers {
  return { want: i.want, goal: i.goal, experience: i.experience ?? null, equipment: i.equipment ?? [], days: i.days ?? [], split: i.split ?? null, diet: i.diet ?? null, avoid: i.avoid ?? [], dislikes: i.dislikes ?? [], rhythm: i.rhythm ?? null };
}

/** A made-up reply shaped like savePlanSetup's, built from the same pure rules. Nothing is saved. */
export function demoSetupResult(a: SetupAnswers, o: SetupOptions, today: string, safe: boolean): PlanSetupResult {
  const want = setupWant(a, o) ?? "both";
  const goal = a.goal ?? "muscle";
  let workout: Extract<PlanSetupResult, { conflict: null }>["workout"] = null;
  if (wantsWorkouts(want)) {
    const split = isSplitGoal(goal) ? chosenSplit(a) : null;
    if (split) {
      const days = trainingOrder(a.days, splitWeekday(today));
      const week = splitWeekView({ split, days });
      if (week) workout = { kind: "split", split, label: splitLabel(split), startsOn: today, days, week, minutes: 60, equipment: setupEquipmentText(setupEquipment(a.equipment)) };
    } else {
      const plan = DEMO_PLAN[goal];
      if (plan) workout = { kind: "plan", slug: plan.slug, name: plan.name, trainingDays: [...a.days].sort((x, y) => x - y), startsOn: today, days: plan.days.map((d, i) => ({ dayNumber: i + 1, ...d })) };
    }
  }
  let mealPlan: Extract<PlanSetupResult, { conflict: null }>["mealPlan"] = null;
  if (wantsMeals(want) && safe) {
    const plates = dietPlates(a.diet);
    const plate = (slot: MealSlot) => (slot === "breakfast" ? plates.breakfast : slot === "lunch" ? plates.lunch : slot === "dinner" ? plates.dinner : plates.snack);
    mealPlan = { slug: "sample-meals", name: `${dietLabel(a.diet)} week`, startedOn: today, avoidsAll: true, today: rhythmSlots(a.rhythm).map((slot) => ({ slot, name: PLATE_MEAL[plate(slot)] ?? "Meal" })) };
  }
  return { conflict: null, workout, mealPlan };
}

const member = (avatarUrl: string | null): SignupCrew["members"][number] => ({ firstName: "Sam", avatarUrl, isOwner: false });
const crew = (id: string, name: string, memberCount: number, recentCheckIns: number, isPublic: boolean, daysPerWeek: number): SignupCrew => ({
  id, name, about: null, memberCount, limit: isPublic ? null : 8, isPublic, daysPerWeek, crewStreak: 0, ownerFirstName: "Sam", members: [member(null), member(null), member(null)].slice(0, Math.min(3, memberCount)),
  requestId: null, requested: false, isMember: false, emoji: "🔥", createdAt: "2026-12-01T00:00:00Z", recentCheckIns, coverUrl: null,
});
/** Made-up crews for the sample crew step. */
export const DEMO_CREWS: SignupCrew[] = [
  crew("demo-1", "Morning Lifters", 124, 312, true, 7),
  crew("demo-2", "5K Starters", 58, 141, true, 7),
  crew("demo-3", "Sunday Long Run Club", 6, 19, false, 4),
];
