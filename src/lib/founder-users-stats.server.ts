import { timingSafeEqual } from "crypto";
import { buildFounderUserStats } from "./founder-users-stats";
import { signAvatarThumbs } from "./media-urls";

export function tokenMatches(given: string | null, expected: string): boolean {
  const a = Buffer.from(given ?? ""), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function all<T>(q: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

export async function loadFounderUserStats(now = new Date()) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const since = new Date(now.getTime() - 36 * 86_400_000).toISOString();
  const [profiles, checkIns, crews, members] = await Promise.all([
    all((f, t) => db.from("profiles").select("id, name, avatar_url, created_at").range(f, t)),
    all((f, t) => db.from("check_ins").select("user_id, group_id, created_at").gte("created_at", since).order("created_at").range(f, t)),
    all((f, t) => db.from("groups").select("id, kind, is_public, ended_at").is("ended_at", null).range(f, t)),
    all((f, t) => db.from("group_members").select("group_id, user_id").range(f, t)),
  ]);
  const { todayPeople, ...rest } = buildFounderUserStats({ now, profiles, checkIns, crews, members });
  const urls = await signAvatarThumbs(db, todayPeople.map((p) => p.avatarPath));
  return {
    ...rest,
    today: todayPeople.map((p) => ({
      firstName: p.firstName,
      avatarUrl: p.avatarPath ? (p.avatarPath.startsWith("http") ? p.avatarPath : urls.get(p.avatarPath) ?? null) : null,
      at: p.at,
    })),
  };
}
