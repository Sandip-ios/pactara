import { dayEntries, dayTotals, fmtNum, localToday } from "./plan-view";
import type { MealPlanContent, MealSlot } from "./types";

/** Browsing never exposes personal eating controls or progress. */
export const mealEatingEnabled = (startedOn: string | null) => startedOn !== null;

/** Convert the Start timestamp on the client, using the member's local calendar. */
export function mealStartLocalDate(startedAt: string | null): string | null {
  if (!startedAt) return null;
  const date = new Date(startedAt);
  return Number.isNaN(date.getTime()) ? null : localToday(date);
}

export function mealDaySubtext(
  plan: Pick<MealPlanContent, "entries" | "recipes">,
  week: number,
  day: number,
  actualStartDay: string | null,
  date: string,
  today: string,
  eaten: readonly { eaten_on: string; slot: MealSlot }[],
  nutrition = true,
): string {
  const entries = dayEntries(plan, week, day);
  if (actualStartDay !== null && date >= actualStartDay && date <= today) {
    const slots = new Set(eaten.filter((r) => r.eaten_on === date).map((r) => r.slot));
    return `${entries.filter((e) => slots.has(e.slot)).length} of ${entries.length} eaten`;
  }
  const sat = new Set(entries.flatMap((e) => (e.sitting ? [e.sitting] : []))).size;
  const meals = sat || entries.filter((e) => !e.slot.startsWith("snack")).length;
  const snacks = sat ? 0 : entries.length - meals;
  const counts = [
    ...(meals ? [`${meals} meal${meals === 1 ? "" : "s"}`] : []),
    ...(snacks ? [`${snacks} snack${snacks === 1 ? "" : "s"}`] : []),
  ].join(" + ");
  return nutrition ? `${counts || "0 meals"} · ${fmtNum(dayTotals(plan, week, day).kcal)} cal` : counts || "0 meals";
}
/** Shared overview/profile subtitle; the catalog has five daily slots. */
export const mealPlanSubtitle = (weeks: number, meals: number | null = null) => `${weeks} weeks · ${meals ? `${meals} meals` : "3 meals and 2 snacks"} a day`;
