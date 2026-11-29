import type { TodayMealInput } from "./home-today";
import { dayEntries, planToday } from "./meal-plans/plan-view";
import type { MealPlanContent, MealSlot } from "./meal-plans/types";

/** Today's meal-plan row: total = the meals in today's plan day (what the plan's today view counts), eaten = those ticked today. */
export function todayMeal(
  plan: Pick<MealPlanContent, "slug" | "name" | "weeks" | "entries">,
  coverUrl: string | null,
  startedOn: string,
  today: string,
  eatenSlots: MealSlot[],
): TodayMealInput {
  const { week, day } = planToday(startedOn, today, plan.weeks);
  const slots = new Set(dayEntries(plan, week, day).map((entry) => entry.slot));
  const eaten = new Set(eatenSlots.filter((slot) => slots.has(slot))).size;
  return { slug: plan.slug, name: plan.name, coverUrl, week, day, eaten, total: slots.size };
}
