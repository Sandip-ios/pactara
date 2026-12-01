import type { SupabaseClient } from "@supabase/supabase-js";
import { blockedPairs } from "@/lib/safety.server";
import { signAvatarThumbs } from "@/lib/media-urls";
import { pickCrew } from "@/lib/trial-ended-summary";

export type TrialEndedMember = { id: string; name: string; avatarUrl: string | null; avatarColor: string };
export type TrialEndedSummary = {
  firstName: string | null;
  daysIn: number;
  workouts: number;
  crews: number;
  crew: { name: string; others: TrialEndedMember[] } | null;
};

const first = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] || "";

export async function loadTrialEndedSummary(db: SupabaseClient, userId: string): Promise<TrialEndedSummary> {
  const [me, days, workouts, memberships, blocked] = await Promise.all([
    db.from("profiles").select("name").eq("id", userId).maybeSingle(),
    db.from("check_ins").select("checkin_date").eq("user_id", userId),
    db.from("workout_sessions").select("id", { count: "exact", head: true }).eq("user_id", userId).not("logged_at", "is", null),
    db.from("group_members").select("group_id, groups!inner(id, name, ended_at)").eq("user_id", userId).is("groups.ended_at", null),
    blockedPairs(db, userId).catch(() => new Set<string>()),
  ]);
  const daysIn = new Set(((days.data ?? []) as { checkin_date: string }[]).map((r) => r.checkin_date)).size;
  const groups = ((memberships.data ?? []) as any[]).map((m) => ({ id: m.group_id as string, name: (m.groups?.name as string) ?? "" }));
  const groupIds = groups.map((g) => g.id);

  let crew: TrialEndedSummary["crew"] = null;
  if (groupIds.length) {
    const [{ data: rows }, { data: partners }] = await Promise.all([
      db.from("group_members").select("group_id, user_id, joined_at").in("group_id", groupIds).neq("user_id", userId).order("joined_at"),
      db.from("partnerships").select("group_id, user_1_id, user_2_id").in("group_id", groupIds).is("ended_at", null),
    ]);
    const others = ((rows ?? []) as { group_id: string; user_id: string }[]).filter((r) => !blocked.has(r.user_id));
    const candidates = groups.map((g) => ({ ...g, others: others.filter((r) => r.group_id === g.id).map((r) => r.user_id) }));
    const best = pickCrew(candidates);
    if (best) {
      const { data: profs } = await db.from("profiles").select("id, name, avatar_url, avatar_color").in("id", best.others);
      const byId = new Map(((profs ?? []) as any[]).map((p) => [p.id as string, p]));
      const ordered = best.others.map((id) => byId.get(id)).filter(Boolean) as any[];
      const signed = await signAvatarThumbs(db, ordered.slice(0, 3).map((p) => p.avatar_url), 96);
      const members: TrialEndedMember[] = ordered.map((p) => ({
        id: p.id,
        name: first(p.name),
        avatarColor: p.avatar_color,
        avatarUrl: p.avatar_url ? (p.avatar_url.startsWith("http") ? p.avatar_url : signed.get(p.avatar_url) ?? null) : null,
      }));
      // Partner crews read "You + First", the same rule as group-display.ts.
      const partner = ((partners ?? []) as any[]).find((p) => p.group_id === best.id);
      let name = best.name;
      if (partner) {
        const otherId = partner.user_1_id === userId ? partner.user_2_id : partner.user_1_id;
        const p = byId.get(otherId);
        if (p) name = `You + ${first(p.name)}`;
      }
      if (members.length) crew = { name, others: members };
    }
  }
  return { firstName: first(me.data?.name) || null, daysIn, workouts: workouts.count ?? 0, crews: groups.length, crew };
}
