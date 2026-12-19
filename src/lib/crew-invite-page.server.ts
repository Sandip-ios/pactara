import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { crewAccessLabel } from "./crew-cover";
import { signCrewCovers } from "./crew-cover.server";
import { isVideoPath, signAvatarThumbs, signFeedMedia, signGridThumbs } from "./media-urls";
import { UUID_RE } from "./public-profile";
import {
  daysToGo, firstName, inviteClips, inviteMode, inviteParticipants, publicOnInvitePage,
  type CrewInvitePage, type InviteAuthor,
} from "./crew-invite-page";

type DB = SupabaseClient<Database>;
type CrewRow = {
  id: string; name: string; about: string | null; owner_id: string; kind: string; discoverable: boolean;
  is_public: boolean; ended_at: string | null; start_date: string | null; duration_days: number | null; cover_path: string | null;
};
type ProfileRow = InviteAuthor & { id: string; name: string | null; avatar_url: string | null; avatar_color: string | null };

const FACE_POOL = 40;
const CLIP_POOL = 40;

/** Everything the signed-out invite page shows. Null when the crew is gone. */
export async function loadCrewInvitePage(
  db: DB,
  input: { groupId: string; via?: string | undefined; from?: string | undefined },
  now: Date = new Date(),
): Promise<CrewInvitePage | null> {
  if (!UUID_RE.test(input.groupId)) return null;
  const { data: raw, error } = await db
    .from("groups")
    .select("id,name,about,owner_id,kind,discoverable,is_public,ended_at,start_date,duration_days,cover_path")
    .eq("id", input.groupId)
    .is("ended_at", null)
    .maybeSingle();
  if (error) throw new Error("Couldn't load this crew.");
  const crew = raw as unknown as CrewRow | null;
  if (!crew) return null;
  const isPublic = crew.is_public === true;

  const roster: { user_id: string; joined_at: string }[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data: page, error: rosterError } = await db
      .from("group_members").select("user_id,joined_at").eq("group_id", crew.id)
      .order("joined_at", { ascending: false }).order("user_id").range(offset, offset + 999);
    if (rosterError) throw new Error("Couldn't load this crew.");
    roster.push(...(page ?? []));
    if ((page?.length ?? 0) < 1000) break;
  }
  const participants = inviteParticipants(isPublic, crew.owner_id, roster.map((m) => m.user_id));
  const memberIds = new Set(participants);

  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  let weekQuery = db.from("check_ins").select("id", { count: "exact", head: true }).eq("group_id", crew.id).gte("created_at", weekAgo);
  if (isPublic) weekQuery = weekQuery.neq("user_id", crew.owner_id);

  const via = (input.via ?? "").trim().toLowerCase().slice(0, 40);
  const from = (input.from ?? "").trim().toLowerCase();
  const fromMember = UUID_RE.test(from) && memberIds.has(from) ? from : null;

  const [owner, week, covers, recent, partner] = await Promise.all([
    db.from("profiles").select("new_version_enabled,app_version").eq("id", crew.owner_id).maybeSingle(),
    weekQuery,
    signCrewCovers(db, [crew]).catch(() => new Map<string, string>()),
    isPublic
      ? db.from("check_ins").select("id,user_id,photo_url,created_at").eq("group_id", crew.id).not("photo_url", "is", null)
          .order("created_at", { ascending: false }).limit(CLIP_POOL)
      : Promise.resolve({ data: [] as { id: string; user_id: string; photo_url: string | null; created_at: string }[] }),
    via ? db.from("referral_partners").select("name").eq("slug", via).eq("crew_id", crew.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const access = crewAccessLabel(crew, owner.data ?? null);
  const checkIns = (recent.data ?? []).map((c) => ({ id: c.id, userId: c.user_id, path: c.photo_url, createdAt: c.created_at }));
  const checkInIds = checkIns.map((c) => c.id);

  // Faces come from the newest joiners; profiles are read only for them, the
  // clip authors and the inviter, never the whole roster.
  const facePool = isPublic ? participants.slice(0, FACE_POOL) : [];
  const profileIds = [...new Set([...facePool, ...checkIns.map((c) => c.userId), ...(fromMember ? [fromMember] : [])])];
  const [profilesRes, hiddenRes, reportRes, postRes] = await Promise.all([
    profileIds.length ? db.from("profiles").select("id,name,avatar_url,avatar_color,is_private,birthday").in("id", profileIds) : Promise.resolve({ data: [] }),
    checkInIds.length ? db.from("hidden_posts").select("post_id").in("post_id", checkInIds) : Promise.resolve({ data: [] }),
    checkInIds.length ? db.from("content_reports").select("target_id").eq("target_type", "post").neq("status", "dismissed").in("target_id", checkInIds) : Promise.resolve({ data: [] }),
    checkInIds.length ? db.from("daily_posts").select("id,check_in_id").in("check_in_id", checkInIds) : Promise.resolve({ data: [] }),
  ]);
  const profiles = new Map(((profilesRes.data ?? []) as unknown as ProfileRow[]).map((p) => [p.id, p]));
  const hiddenIds = new Set<string>();
  for (const h of (hiddenRes.data ?? []) as { post_id: string }[]) hiddenIds.add(h.post_id);
  for (const r of (reportRes.data ?? []) as { target_id: string | null }[]) if (r.target_id) hiddenIds.add(r.target_id);
  // Hides and reports can also point at the day's post that wraps a check-in.
  const dayPosts = ((postRes.data ?? []) as { id: string; check_in_id: string | null }[]).filter((p) => p.check_in_id);
  if (dayPosts.length) {
    const ids = dayPosts.map((p) => p.id);
    const [h2, r2] = await Promise.all([
      db.from("hidden_posts").select("post_id").in("post_id", ids),
      db.from("content_reports").select("target_id").eq("target_type", "post").neq("status", "dismissed").in("target_id", ids),
    ]);
    const flagged = new Set<string>([
      ...((h2.data ?? []) as { post_id: string }[]).map((h) => h.post_id),
      ...((r2.data ?? []) as { target_id: string | null }[]).flatMap((r) => (r.target_id ? [r.target_id] : [])),
    ]);
    for (const p of dayPosts) if (flagged.has(p.id) && p.check_in_id) hiddenIds.add(p.check_in_id);
  }

  const clipRows = inviteClips(checkIns, { isPublic, ownerId: crew.owner_id, memberIds, authors: profiles, hiddenIds, today: now });
  const faceIds = facePool.filter((id) => publicOnInvitePage(profiles.get(id), now)).slice(0, 3);

  const clipPaths = clipRows.map((c) => c.path);
  const avatarIds = [...new Set([...faceIds, ...clipRows.map((c) => c.userId), ...(fromMember ? [fromMember] : [])])];
  const [avatars, thumbs, videos] = await Promise.all([
    signAvatarThumbs(db, avatarIds.map((id) => profiles.get(id)?.avatar_url), 128),
    signGridThumbs(db, clipPaths),
    signFeedMedia(db, clipPaths.filter((p): p is string => !!p && isVideoPath(p))),
  ]);
  const backend = process.env["SUPABASE_URL"] ?? "";
  const browser = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const pub = (url: string | null | undefined) => (url ? (backend && browser ? url.replace(backend, browser) : url) : null);
  const avatar = (id: string) => {
    const path = profiles.get(id)?.avatar_url;
    return path ? pub(avatars.get(path) ?? (path.startsWith("https://") ? path : null)) : null;
  };
  const person = (id: string) => ({
    firstName: firstName(profiles.get(id)?.name) || "Member",
    avatarUrl: avatar(id),
    color: profiles.get(id)?.avatar_color || "#7C3AED",
  });

  const partnerName = firstName((partner.data as { name?: string | null } | null)?.name);
  const inviter = partnerName
    ? { firstName: partnerName, avatarUrl: null }
    : fromMember && firstName(profiles.get(fromMember)?.name)
      ? { firstName: firstName(profiles.get(fromMember)?.name), avatarUrl: avatar(fromMember) }
      : null;

  return {
    id: crew.id,
    name: crew.name,
    about: crew.about?.trim() || null,
    coverUrl: crew.cover_path ? pub(covers.get(crew.cover_path)) : null,
    access: { label: access.label === "Public" ? "Public crew" : access.label, icon: access.icon },
    mode: inviteMode(access.label),
    daysToGo: daysToGo(crew.start_date, crew.duration_days, now.toISOString().slice(0, 10)),
    memberCount: participants.length,
    checkInsThisWeek: week.count ?? 0,
    inviter,
    faces: faceIds.map(person),
    clips: clipRows.flatMap((c) => {
      const path = c.path as string;
      const video = isVideoPath(path);
      const videoUrl = video ? pub(videos.get(path)) : null;
      const imageUrl = pub(thumbs.get(path));
      if (video ? !videoUrl : !imageUrl) return [];
      return [{ id: c.id, kind: video ? ("video" as const) : ("photo" as const), imageUrl, videoUrl, ...person(c.userId) }];
    }),
  };
}
