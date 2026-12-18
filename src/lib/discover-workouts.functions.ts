import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  filterCards,
  mostSavedThisWeek,
  pageOf,
  parseEquipment,
  parseMuscle,
  parseSort,
  parseTime,
  type DiscoverCard,
} from "@/lib/discover-workouts";

type Input = { muscle?: string; equipment?: string; time?: string; sort?: string; q?: string; offset?: number; withTop?: boolean; community?: boolean };

export type DiscoverWorkoutsPage = { top: DiscoverCard[]; items: DiscoverCard[]; total: number; nextOffset: number | null };

/**
 * Discover › Workouts and the Workouts list page. Visibility (Pactara, or a
 * new-version, public, 18+ author with no block either way) is decided by the
 * discover_workout_feed RPC, which returns snapshot fields and counts only.
 */
export const getDiscoverWorkouts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: Input) => ({
    muscle: parseMuscle(i?.muscle),
    equipment: parseEquipment(i?.equipment),
    time: parseTime(i?.time),
    sort: i?.sort ? parseSort(i.sort) : null,
    q: String(i?.q ?? "").slice(0, 80),
    offset: Math.max(0, Math.floor(Number(i?.offset) || 0)),
    withTop: !!i?.withTop,
    /** Members' workouts only: leaves out Pactara's own. Visibility rules are unchanged. */
    community: !!i?.community,
  }))
  .handler(async ({ context, data }): Promise<DiscoverWorkoutsPage> => {
    const { loadDiscoverCards } = await import("./discover-cards.server");
    const cards = await loadDiscoverCards(context.supabase);
    const list = filterCards(data.community ? cards.filter((c) => !c.pactara) : cards, data);
    const { items, nextOffset } = pageOf(list, data.offset);
    return { top: data.withTop ? mostSavedThisWeek(cards) : [], items, total: list.length, nextOffset };
  });
