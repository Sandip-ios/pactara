import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getLiftHistory, startLoggedSession, type SavedWorkout } from "@/lib/lifts.functions";
import { claimWorkoutExercises } from "@/lib/new-workout.functions";
import { LIFT_HISTORY_KEY, exerciseLibraryQuery, libraryCovering, type LibraryExercise } from "@/lib/exercise-library";
import { showTopError } from "@/components/workout/savedToast";
import { useAppVersion } from "@/hooks/use-app-version";
import { buildLiveExercise, liveExercises, setActiveWorkout, uid, updateActiveWorkout, type ActiveWorkout, type LiveExercise } from "@/lib/active-workout";
import { parseDose } from "@/lib/lift-rules";
import { cleanCircuits, withoutCircuits } from "@/lib/workout-circuit";
import { checkInActivityFor, dayForWeek, movesForWeek, weekNoteFor, type Plan } from "@/lib/workout-plans";
import type { MyActivePlan } from "@/lib/plans.functions";

const activeGroupId = () => {
  try {
    return localStorage.getItem("active-group-id");
  } catch {
    return null;
  }
};

/** Starts a saved workout or a plan day and opens the logger (only ever on an explicit Start). */
export function useStartWorkout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const version = useAppVersion();
  const startFn = useServerFn(startLoggedSession);
  const claimFn = useServerFn(claimWorkoutExercises);

  const byId = (lib: readonly LibraryExercise[]) => new Map(lib.map((e) => [e.id, e]));
  const history = () => qc.ensureQueryData({ queryKey: LIFT_HISTORY_KEY, queryFn: () => getLiftHistory(), networkMode: "always" });
  const load = async () => {
    const [lib, hist] = await Promise.all([qc.ensureQueryData(exerciseLibraryQuery), history()]);
    return { lib: byId(lib), hist };
  };

  const begin = (w: Omit<ActiveWorkout, "v" | "id" | "sessionId" | "startedAt" | "focusKey" | "rest" | "groupId">) => {
    const full: ActiveWorkout = { ...w, v: 1, id: uid(), sessionId: null, startedAt: Date.now(), focusKey: null, rest: null, groupId: activeGroupId() };
    setActiveWorkout(full);
    // From the Start screen, replace it so the logger's chevron returns to where you were.
    navigate({ to: "/workout/log", replace: window.location.pathname === "/workout" });
    // The crew sees you working out; fine to fail offline (saved on finish).
    startFn({ data: { groupId: full.groupId, title: full.title, workoutId: full.workoutId } })
      .then(({ sessionId }) => {
        if (sessionId) updateActiveWorkout((x) => (x.id === full.id ? { ...x, sessionId } : x));
      })
      .catch(() => {});
  };

  return {
    /**
     * A saved workout, or a past session done again (`id: null` when it isn't
     * saved). Starts with every exercise or not at all: a library that lacks
     * one is fetched again first. False when it did not start.
     */
    async startSaved(workout: Pick<SavedWorkout, "name" | "exercises"> & { id: string | null }, from: string | null = null, opts: { /** A generated workout: its first items are the warm-up, ticked in the logger and never logged. */ warmupCount?: number; /** Someone else's workout: its share code, for exercises only its author has. */ shareCode?: string | null } = {}): Promise<boolean> {
      // The classic logger has no circuits: there they are normal sets.
      const shown = (items: SavedWorkout["exercises"]) => (version === "new" ? cleanCircuits(items) : withoutCircuits(items));
      const idsOf = (items: SavedWorkout["exercises"]) => items.map((i) => i.exerciseId);
      let exercises: LiveExercise[] | null;
      let unit: ActiveWorkout["unit"];
      try {
        const [first, hist] = await Promise.all([libraryCovering(qc, idsOf(workout.exercises)), history()]);
        unit = hist.unit;
        exercises = liveExercises(shown(workout.exercises), byId(first), hist, opts.warmupCount);
        const source = opts.shareCode ?? workout.id;
        if (!exercises && source) {
          // Still missing after a fresh library: it holds its author's own exercises, so the member gets theirs.
          const own = await claimFn({ data: { id: source } });
          if (own) exercises = liveExercises(shown(own), byId(await libraryCovering(qc, idsOf(own))), hist, opts.warmupCount);
        }
      } catch (e) {
        console.error("[workout] start failed", e);
        showTopError("Couldn't start. Check your connection and try again.", version);
        return false;
      }
      if (!exercises) {
        showTopError("An exercise in this workout isn't available. Edit the workout and try again.", version);
        return false;
      }
      begin({ title: workout.name, workoutId: workout.id, unit, plan: null, from, untracked: [], exercises });
      return true;
    },
    /**
     * A plan day in the logger with its doses prefilled. Only your plan's next
     * day carries the plan tag (and moves the plan on); any other day you pick
     * logs the same moves as a normal workout.
     */
    async startPlan(plan: Plan, active: MyActivePlan | null, pos?: { week: number; day: number }) {
      const { lib, hist } = await load();
      const week = pos?.week ?? active?.currentWeek ?? 1;
      const dayNumber = pos?.day ?? active?.nextDay ?? 1;
      const day = dayForWeek(plan, dayNumber, week);
      if (!day) return;
      const lighter = weekNoteFor(plan, week)?.lighter ?? false;
      const exercises: LiveExercise[] = [];
      const untracked: { name: string; dose: string }[] = [];
      for (const m of movesForWeek(day.moves, lighter)) {
        const ex = m.exercise_id ? lib.get(m.exercise_id) : undefined;
        if (!ex) {
          untracked.push({ name: m.name, dose: m.dose });
          continue;
        }
        const live = buildLiveExercise(ex, hist.byExercise[ex.id], { unit: hist.unit, target: parseDose(m.dose), isPlan: true });
        exercises.push(live);
      }
      const isNext = !!active && active.planId === plan.id && active.currentWeek === week && active.nextDay === dayNumber;
      begin({
        title: day.title,
        workoutId: null,
        from: "your plan",
        unit: hist.unit,
        untracked,
        exercises,
        plan:
          isNext && active
            ? {
                userPlanId: active.id,
                slug: plan.slug,
                planName: plan.name,
                week,
                day: dayNumber,
                activity: checkInActivityFor(day),
              }
            : null,
      });
    },
  };
}
