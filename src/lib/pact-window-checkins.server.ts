import type { SupabaseClient } from "@supabase/supabase-js";

export type PactCheckInWindow = { crewId: string; start: string; lastDay: string };

/** Load only the viewer's check-ins inside each finished pact, with no recent-history lookback. */
export async function loadOwnPactWindowCheckIns(
  supabase: SupabaseClient,
  userId: string,
  pacts: PactCheckInWindow[],
): Promise<Map<string, Set<string>>> {
  const entries = await Promise.all(pacts.map(async (pact) => {
    const { data, error } = await supabase
      .rpc("crew_checkin_status")
      .select("group_id, user_id, checkin_date")
      .eq("group_id", pact.crewId)
      .eq("user_id", userId)
      .gte("checkin_date", pact.start)
      .lte("checkin_date", pact.lastDay)
      .limit(20000);
    if (error) throw new Error("Could not load pact check-ins");
    const rows = (data ?? []) as unknown as { checkin_date: string }[];
    return [pact.crewId, new Set<string>(rows.map((row) => row.checkin_date))] as const;
  }));
  return new Map(entries);
}
