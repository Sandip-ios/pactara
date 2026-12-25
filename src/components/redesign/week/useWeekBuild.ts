import { useCallback, useMemo } from "react";
import { dailyMain, dailyWarmup, type DailyStoryCard } from "@/lib/daily-workout";
import { doseText } from "@/lib/week-plan";
import type { BuiltWorkout, WeekItem } from "@/lib/week-view";
import { useSplitCard } from "../home/useSplitCard";
import type { useDailyStories } from "../home/useDailyStories";

/**
 * A day's exercises and real length for the week rows: a ready-made plan's own
 * moves, or the split workout built the way that day's tile is. Shared by Your
 * week and the setup's last screen, so both show the same workout for a date.
 */
export function useWeekBuild(stories: ReturnType<typeof useDailyStories>) {
  const cardFor = useSplitCard(stories);
  const map = stories.map;
  // One card per date and part for as long as what it is built from stays the same (a new builder starts a new map).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cards = useMemo(() => new Map<string, DailyStoryCard | null>(), [cardFor]);
  const cardOf = useCallback((date: string, item: WeekItem): DailyStoryCard | null => {
    if (item.kind !== "split") return null;
    const key = `${date}:${item.part}`;
    if (!cards.has(key)) cards.set(key, cardFor(date, item));
    return cards.get(key) ?? null;
  }, [cards, cardFor]);
  const build = useCallback((date: string, item: WeekItem): BuiltWorkout | null => {
    const art = (id: string | null) => { const e = id ? map.get(id) : undefined; return { image: e?.imageStart ?? null, bg: e?.imageBg ?? null }; };
    if (item.kind === "plan") return { minutes: item.minutes, exercises: item.moves.map((m) => ({ id: m.exerciseId, name: m.name, dose: m.dose, ...art(m.exerciseId) })) };
    const card = cardOf(date, item);
    if (!card) return null;
    const tile = (m: { exerciseId: string; name: string; dose: Parameters<typeof doseText>[0] }) => ({ id: m.exerciseId, name: m.name, dose: doseText(m.dose), ...art(m.exerciseId) });
    return { minutes: card.daily.workout.minutes, exercises: dailyMain(card.daily.workout).map(tile), warmup: dailyWarmup(card.daily.workout).map(tile) };
  }, [cardOf, map]);
  return { cardOf, build };
}
