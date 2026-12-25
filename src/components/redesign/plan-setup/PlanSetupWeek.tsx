import { useEffect, useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { getMyWeek } from '@/lib/my-week.functions';
import { setupWant } from '@/lib/plan-setup-flow';
import { nextSevenDays, payoffLine, payoffNotes, payoffOpenDay, payoffWeeks, savedWeek, savedWorkoutCount } from '@/lib/setup-week';
import { weekDayViews } from '@/lib/week-view';
import { useDailyStories } from '../home/useDailyStories';
import { useWeekBuild } from '../week/useWeekBuild';
import { PayoffScreen, type PayoffHostProps } from './PlanSetupResult';

/** How long the exercises may take after the week itself has arrived before the days show without them. */
const EXERCISES_WAIT_MS = 6000;

/**
 * The setup's last screen for a signed-in member: the real saved week, loaded
 * and built exactly like /my-week (getMyWeek, weekDayViews, the same split
 * workout builder), so this screen, the feed and the week page agree. It loads
 * from the moment the save succeeds. If the load fails, the days come from the
 * save's own reply (names and rest days, no exercises); never an error.
 */
export function PlanSetupWeek({ result, answers, options, today, firstName, shown, button, busy, onNext }: PayoffHostProps) {
  const hasWeek = !!result.workout || !!result.mealPlan;
  const fetchWeek = useServerFn(getMyWeek);
  // Seven days from today usually span two calendar weeks.
  const loaded = useQueries({
    queries: payoffWeeks(today).map(week => ({ queryKey: ['my-week', today, week], queryFn: () => fetchWeek({ data: { today, week } }), staleTime: 30_000, retry: 1, enabled: hasWeek })),
  });
  const stories = useDailyStories();
  const { build } = useWeekBuild(stories);

  const failed = loaded.some(q => q.isError);
  const stamp = loaded.map(q => q.dataUpdatedAt).join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const weeks = useMemo(() => (loaded.every(q => q.data) ? loaded.map(q => q.data!) : null), [stamp]);
  // The week came back without what was just saved: the save's own reply is the truth to show.
  const empty = !!weeks && !weeks.some(w => w.workouts || w.hasMeals);
  const useSaved = failed || empty;
  const needsExercises = !!weeks && weeks.some(w => w.workouts === 'split') && !stories.ready && !stories.inputs.isError;
  const [patient, setPatient] = useState(true);
  useEffect(() => {
    if (!needsExercises) return;
    const t = setTimeout(() => setPatient(false), EXERCISES_WAIT_MS);
    return () => clearTimeout(t);
  }, [needsExercises]);

  const days = useMemo(() => {
    if (!hasWeek) return [];
    if (useSaved) return weekDayViews(savedWeek(result, answers, today), { running: false, build: () => null });
    if (!weeks || (needsExercises && patient)) return null;
    return nextSevenDays(weeks.flatMap(w => weekDayViews(w, { running: false, build })), today);
  }, [hasWeek, useSaved, result, answers, today, weeks, needsExercises, patient, build]);
  const open = days ? payoffOpenDay(days) : null;
  const real = weeks?.[0] ?? null;

  // The open day's pictures are fetched while the screens before it still show.
  useEffect(() => {
    const day = days?.find(d => d.date === open);
    if (shown || !day) return;
    for (const src of [day.photo?.src, ...day.meals.map(m => m.photo)]) if (src) { const img = new Image(); img.src = src; }
  }, [days, open, shown]);

  if (!shown) return null;
  return <PayoffScreen
    firstName={firstName}
    line={payoffLine(real && !useSaved
      // The real week knows the part this setup left alone (meals added to workouts they already had).
      ? { workouts: real.workouts ? real.answers.days.length || savedWorkoutCount(result.workout) : null, meals: real.hasMeals }
      : { workouts: savedWorkoutCount(result.workout), meals: !!result.mealPlan })}
    notes={payoffNotes(result, setupWant(answers, options) ?? 'both')}
    days={days}
    open={open}
    button={button}
    busy={busy}
    onNext={onNext}
  />;
}
