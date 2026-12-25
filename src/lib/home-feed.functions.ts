import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { homePage, type HomeEntry, type HomeRef } from "./home-feed";
import { signAvatarThumbs } from "./media-urls";
import { stabilizeSignedUrls } from "./stable-urls";
const pageInput = z.object({
  tab: z.enum(["following", "for-you"]),
  before: z
    .object({ at: z.string().datetime({ offset: true }), key: z.string().max(80) })
    .nullable()
    .optional(),
});
type HomeCardContext = { supabase: unknown; userId: string };
/**
 * What each shown check-in card would otherwise ask for one request at a time: its attached
 * workout and meal. Only for check-ins this page already returned; a part that fails is left
 * out, so that card asks for it itself as before.
 */
async function loadHomeCards(supabase: SupabaseClient, context: HomeCardContext, entries: HomeEntry[]) {
  const checkIns = entries.flatMap((e) => (e.kind === "checkin" ? [e.checkIn] : []));
  const raw = (id: string) => id.replace(/^c-/, "");
  const withWorkout = checkIns.filter((c) => c.workout || c.plan).map((c) => raw(c.id));
  const [{ loadCheckInWorkout }, { shownCheckInMeals }] = await Promise.all([import("./checkin-workout.server"), import("./meals.server")]);
  type CardWorkout = Awaited<ReturnType<typeof loadCheckInWorkout>>;
  const [workoutList, meals] = await Promise.all([
    Promise.all(withWorkout.map((id) => loadCheckInWorkout(supabase, context.userId, id).then((w) => [id, w] as const).catch(() => null))),
    shownCheckInMeals(context as Parameters<typeof shownCheckInMeals>[0], checkIns.map((c) => raw(c.id))).catch(() => null),
  ]);
  const workouts: Record<string, CardWorkout> = {};
  for (const pair of workoutList) if (pair) workouts[pair[0]] = pair[1];
  return { workouts, meals: meals ?? {} };
}
export const getNewHomeFeed = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => pageInput.parse(data))
  .handler(async ({ context, data }) => {
    const supabase = context.supabase as unknown as SupabaseClient;
    const { loadSocialPostsForViewer } = await import("./social-post-load.server");
    const { data: rawRefs, error } = await supabase.rpc("get_new_home_refs", {
      _tab: data.tab,
      _before: data.before ?? null,
    });
    if (error) throw new Error("Could not load Home");
    const { page, next } = homePage((rawRefs ?? []) as HomeRef[]);
    const postIds = page.filter((r) => r.kind === "post").map((r) => r.id);
    const { loadHomeCheckIns } = await import("./home-checkin-view.server");
    const [posts, checks] = await Promise.all([
      postIds.length
        ? supabase
            .from("social_posts")
            .select("*")
            .in("id", postIds)
            .then(({ data: rows, error }) => {
              if (error) throw new Error("Could not load Home");
              return loadSocialPostsForViewer(
                supabase,
                context.userId,
                (rows ?? []) as Record<string, unknown>[],
              );
            })
        : [],
      loadHomeCheckIns(
        supabase,
        context.userId,
        page.filter((r) => r.kind === "checkin"),
      ),
    ]);
    const postById = new Map(posts.map((p) => [p.id, p]));
    const checkByKey = new Map(checks.map((c) => [c.key, c]));
    const entries: HomeEntry[] = page.flatMap((ref): HomeEntry[] => {
      if (ref.kind === "post") {
        const post = postById.get(ref.id);
        return post ? [{ kind: "post", key: ref.key, post }] : [];
      }
      const check = checkByKey.get(ref.key);
      return check ? [check] : [];
    });
    const cards = await loadHomeCards(supabase, context, entries);
    return stabilizeSignedUrls({ entries, next, cards });
  });
export const getNewHomeSuggestions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("get_new_home_suggestions");
    if (error) throw new Error("Could not load suggestions");
    const people = (data ?? []) as {
      id: string;
      name: string | null;
      avatar_url: string | null;
      avatar_color: string | null;
      bio_line: string | null;
      followers: number | null;
    }[];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const avatars = await signAvatarThumbs(
      supabaseAdmin,
      people.map((p) => p.avatar_url),
    );
    return people.map((p) => ({
      id: p.id,
      name: p.name?.trim() || "Member",
      avatarUrl: p.avatar_url
        ? p.avatar_url.startsWith("http")
          ? p.avatar_url
          : (avatars.get(p.avatar_url) ?? null)
        : null,
      avatarColor: p.avatar_color ?? "#7C3AED",
      bioLine: p.bio_line ?? null,
      followers: p.followers ?? 0,
    }));
  });

export const getHomeFollowState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ target: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    const { data: profile, error } = await context.supabase.rpc("get_profile", {
      target: data.target,
    });
    if (error) throw new Error("Could not load follow state");
    const p = profile as { relationship?: string; can_follow?: boolean } | null;
    return { relationship: p?.relationship ?? "none", canFollow: p?.can_follow === true };
  });

export const getNewHomeCheckIn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ context, data }) => {
    const { loadHomeCheckIns } = await import("./home-checkin-view.server");
    const entries = await loadHomeCheckIns(
      context.supabase as unknown as SupabaseClient,
      context.userId,
      [
        {
          kind: "checkin",
          id: data.id,
          key: `checkin:${data.id}`,
          created_at: "",
          group_id: null,
          crew_name: null,
        },
      ],
    );
    return stabilizeSignedUrls(entries[0] ?? null);
  });
