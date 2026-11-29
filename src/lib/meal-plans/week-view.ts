import { dayEntries, dayTotals, fmtNum } from "./plan-view";
import type { MealPlanContent, MealSlot } from "./types";

/** Browsing never exposes personal eating controls or progress. */
export const mealEatingEnabled = (startedOn: string | null) => startedOn !== null;

export function mealDaySubtext(
  plan: Pick<MealPlanContent, "entries" | "recipes">,
  week: number,
  day: number,
  startedOn: string | null,
  date: string,
  today: string,
  eaten: readonly { eaten_on: string; slot: MealSlot }[],
): string {
  const entries = dayEntries(plan, week, day);
  if (mealEatingEnabled(startedOn) && date <= today) {
    const slots = new Set(eaten.filter((r) => r.eaten_on === date).map((r) => r.slot));
    return `${entries.filter((e) => slots.has(e.slot)).length} of ${entries.length} eaten`;
  }
  const meals = entries.filter((e) => !e.slot.startsWith("snack")).length;
  const snacks = entries.length - meals;
  const counts = [
    ...(meals ? [`${meals} meal${meals === 1 ? "" : "s"}`] : []),
    ...(snacks ? [`${snacks} snack${snacks === 1 ? "" : "s"}`] : []),
  ].join(" + ");
  return `${counts || "0 meals"} · ${fmtNum(dayTotals(plan, week, day).kcal)} cal`;
}