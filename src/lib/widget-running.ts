import type { ActiveWorkout } from "./active-workout";
import type { WidgetRunningWorkout } from "@pactara/widget";

/**
 * What the widget shows for the workout running on this phone ("Exercise 2 of
 * 3 · Romanian Deadlift"). Pure; the current exercise is the focused one, else
 * the first with an unfinished set, else the last.
 */
export function runningSnapshot(w: ActiveWorkout): WidgetRunningWorkout {
  // The warm-up is not an exercise: "Exercise 2 of 8" counts the same eight as every screen.
  const list = w.exercises.filter((e) => !e.warmup);
  const timerKey = w.circuitRun?.exKey;
  let index = timerKey ? list.findIndex((e) => e.key === timerKey) : w.focusKey ? list.findIndex((e) => e.key === w.focusKey) : -1;
  if (index < 0) index = list.findIndex((e) => e.sets.some((s) => !s.done));
  if (index < 0) index = Math.max(0, list.length - 1);
  return {
    startedAt: w.startedAt,
    title: w.title,
    exerciseIndex: list.length ? index + 1 : 0,
    exerciseCount: list.length,
    exerciseName: list[index]?.name ?? null,
  };
}
