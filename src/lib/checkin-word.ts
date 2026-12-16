import { getWorkoutCheckIn } from "@/lib/active-workout";
import { dayWord, titleFocus } from "@/lib/day-filter";
import { getPlanCheckIn } from "@/lib/plan-checkin";

/**
 * The filter word a check-in opens on. The attached workout only carries its title, so the word comes
 * from the focus named in it ("Back & Biceps Builder" gives BACK DAY); `pickedFrom` is that title.
 */
export function checkInDefaultWord(): { word: string; pickedFrom: string | null } {
  const titles = [getWorkoutCheckIn()?.title, getPlanCheckIn()?.planName].filter((t): t is string => !!t);
  const named = titles.find((t) => titleFocus(t).length > 0) ?? null;
  return { word: dayWord(titleFocus(named)), pickedFrom: named };
}
