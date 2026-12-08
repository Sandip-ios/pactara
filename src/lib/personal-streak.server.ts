import type { SupabaseClient } from "@supabase/supabase-js";
import { hasNoCountingCrew } from "./personal-streak";

/** Local dates of a member's solo ("Just me") check-ins. */
export async function soloCheckInDates(client: SupabaseClient, userId: string): Promise<string[]> {
  const { data } = await client.from("check_ins").select("checkin_date").eq("user_id", userId).is("group_id", null).limit(5000);
  return ((data ?? []) as { checkin_date: string }[]).map((r) => r.checkin_date);
}

/** Solo check-in dates for many members at once (service client: crewmates' solo rows are not readable as the viewer). */
export async function soloDatesByUser(userIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!userIds.length) return out;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("check_ins").select("user_id, checkin_date").in("user_id", userIds).is("group_id", null).limit(20000);
  for (const r of (data ?? []) as { user_id: string; checkin_date: string }[]) {
    const list = out.get(r.user_id) ?? [];
    list.push(r.checkin_date);
    out.set(r.user_id, list);
  }
  return out;
}

/** True when no crew still counts on the member's local day (the "Just me" case). */
export async function hasNoActiveCrew(client: SupabaseClient, userId: string): Promise<boolean> {
  const [memberships, profile] = await Promise.all([
    client.from("group_members").select("groups!inner(ended_at, start_date, duration_days, created_at)").eq("user_id", userId),
    client.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
  ]);
  if (memberships.error || profile.error) throw new Error("Couldn't check your crews. Try again.");
  type Crew = Parameters<typeof hasNoCountingCrew>[0][number];
  const rows = (memberships.data ?? []) as unknown as { groups: Crew }[];
  return hasNoCountingCrew(rows.map((m) => m.groups), profile.data?.timezone || "UTC");
}
