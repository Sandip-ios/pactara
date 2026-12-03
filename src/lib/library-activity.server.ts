import type { SupabaseClient } from "@supabase/supabase-js";
import { signAvatarThumbs } from "./media-urls";
import { libraryActivityRead, unreadLibraryCount } from "./activity-read-cutoff";

/* Library-post Activity rows (tags, comments on my posts, replies to my comments), shared by Activity and its unread count. */

type Row = Record<string, unknown>;
const sb = (c: unknown) => c as SupabaseClient;

async function readActivityKeys(client: unknown, userId: string, keys: string[]): Promise<Set<string>> {
  if (!keys.length) return new Set();
  const { data } = await sb(client).from("notification_reads").select("item_key").eq("user_id", userId).in("item_key", keys.slice(0, 300));
  return new Set(((data ?? []) as Row[]).map((r) => r["item_key"] as string));
}

export async function socialCommentActivity(client: unknown, userId: string, withMedia = true) {
    const me = userId;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const [{ data: myPosts }, { data: myComments }] = await Promise.all([
      supabaseAdmin.from("social_posts").select("id").eq("user_id", me).eq("status", "live").limit(200),
      supabaseAdmin.from("social_post_comments").select("id").eq("user_id", me).gte("created_at", since).limit(300),
    ]);
    const postIds = ((myPosts ?? []) as Row[]).map((p) => p["id"] as string);
    const myCommentIds = ((myComments ?? []) as Row[]).map((c) => c["id"] as string);
    const cols = "id, post_id, user_id, parent_comment_id, created_at";
    const [{ data: onMine }, { data: replies }] = await Promise.all([
      postIds.length ? supabaseAdmin.from("social_post_comments").select(cols).in("post_id", postIds).neq("user_id", me).gte("created_at", since).order("created_at", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
      myCommentIds.length ? supabaseAdmin.from("social_post_comments").select(cols).in("parent_comment_id", myCommentIds).neq("user_id", me).gte("created_at", since).order("created_at", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
    ]);
    const { blockedPairs } = await import("./safety.server");
    const { socialCommentRecipients } = await import("./social-comment-notify");
    const blocked = await blockedPairs(supabaseAdmin, me);
    const mineSet = new Set(postIds);
    const myCommentSet = new Set(myCommentIds);
    const byId = new Map<string, Row>();
    for (const c of [...((onMine ?? []) as Row[]), ...((replies ?? []) as Row[])]) byId.set(c["id"] as string, c);
    const rows = [...byId.values()].flatMap((c) => {
      const parent = c["parent_comment_id"] as string | null;
      const mine = socialCommentRecipients({
        actorId: c["user_id"] as string,
        ownerId: mineSet.has(c["post_id"] as string) ? me : null,
        parentAuthorId: parent && myCommentSet.has(parent) ? me : null,
        blocked,
      })[0];
      return mine ? [{ c, kind: mine.kind }] : [];
    });
    if (!rows.length) return [];
    const actorIds = [...new Set(rows.map((r) => r.c["user_id"] as string))];
    const ids = [...new Set(rows.map((r) => r.c["post_id"] as string))];
    const [{ data: actors }, { data: items }, { data: live }] = await Promise.all([
      supabaseAdmin.from("profiles").select("id, name, username, avatar_url").in("id", actorIds),
      supabaseAdmin.from("social_post_items").select("post_id, kind, path, poster_path, position").in("post_id", ids).order("position"),
      supabaseAdmin.from("social_posts").select("id").in("id", ids).eq("status", "live"),
    ]);
    const liveIds = new Set(((live ?? []) as Row[]).map((p) => p["id"] as string));
    const byActor = new Map(((actors ?? []) as Row[]).map((a) => [a["id"] as string, a]));
    const firstItem = new Map<string, Row>();
    for (const i of (items ?? []) as Row[]) if (!firstItem.has(i["post_id"] as string)) firstItem.set(i["post_id"] as string, i);
    const thumb = (i: Row | undefined) => (i ? ((i["kind"] === "video" ? i["poster_path"] : i["path"]) as string | null) : null);
    const { signFeedMedia } = await import("./media-urls");
    const [signed, avatars] = !withMedia ? [new Map<string, string>(), new Map<string, string>()] : await Promise.all([
      signFeedMedia(supabaseAdmin, [...firstItem.values()].map(thumb).filter((p): p is string => !!p), "posts"),
      signAvatarThumbs(supabaseAdmin, ((actors ?? []) as Row[]).map((a) => a["avatar_url"] as string | null)),
    ]);
    const readSet = await readActivityKeys(client, me, rows.map(({ c }) => `social-comment:${c["id"] as string}`));
    return rows.flatMap(({ c, kind }) => {
      const postId = c["post_id"] as string;
      const a = byActor.get(c["user_id"] as string);
      if (!a || !liveIds.has(postId)) return [];
      const item = firstItem.get(postId);
      const path = thumb(item);
      const av = (a["avatar_url"] as string | null) ?? null;
      return [{
        key: `social-comment:${c["id"] as string}`, kind, read: libraryActivityRead(c["created_at"] as string, readSet.has(`social-comment:${c["id"] as string}`)), postId, commentId: c["id"] as string, actorId: a["id"] as string,
        actorName: ((a["name"] as string | null) ?? "").trim() || (a["username"] as string | null) || "Someone",
        avatar: av ? (av.startsWith("http") ? av : avatars.get(av) ?? null) : null,
        createdAt: c["created_at"] as string,
        media: path ? signed.get(path) ?? null : null,
        mediaKind: (item?.["kind"] as "photo" | "video" | undefined) ?? null,
      }];
    });
}

export async function tagActivity(client: unknown, userId: string, withMedia = true) {
    const supabase = sb(client);
    const { data: tags } = await supabase.from("social_post_tags").select("post_id, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(60);
    const ids = ((tags ?? []) as Row[]).map((t) => t["post_id"] as string);
    if (!ids.length) return [];
    const [{ data: posts }, { data: hidden }, { data: items }] = await Promise.all([
      supabase.from("social_posts").select("id, user_id, status").in("id", ids).eq("status", "live"),
      supabase.from("hidden_posts").select("post_id").eq("user_id", userId).in("post_id", ids),
      supabase.from("social_post_items").select("post_id, kind, path, poster_path, position").in("post_id", ids).order("position"),
    ]);
    const hiddenIds = new Set(((hidden ?? []) as Row[]).map((h) => h["post_id"] as string));
    const live = new Map(((posts ?? []) as Row[]).filter((p) => p["user_id"] !== userId && !hiddenIds.has(p["id"] as string)).map((p) => [p["id"] as string, p["user_id"] as string]));
    const { blockedPairs } = await import("./safety.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const blocked = await blockedPairs(supabaseAdmin, userId);
    const authorIds = [...new Set([...live.values()])].filter((id) => !blocked.has(id));
    const { data: authors } = authorIds.length ? await supabaseAdmin.from("profiles").select("id, name, username, avatar_url").in("id", authorIds) : { data: [] };
    const byAuthor = new Map(((authors ?? []) as Row[]).map((a) => [a["id"] as string, a]));
    const firstItem = new Map<string, Row>();
    for (const i of (items ?? []) as Row[]) if (!firstItem.has(i["post_id"] as string)) firstItem.set(i["post_id"] as string, i);
    const thumbPaths = [...firstItem.values()].map((i) => (i["kind"] === "video" ? i["poster_path"] : i["path"]) as string | null).filter((p): p is string => !!p);
    const { signFeedMedia } = await import("./media-urls");
    const [signed, avatars] = !withMedia ? [new Map<string, string>(), new Map<string, string>()] : await Promise.all([signFeedMedia(supabase, thumbPaths, "posts"), signAvatarThumbs(supabaseAdmin, ((authors ?? []) as Row[]).map((a) => a["avatar_url"] as string | null))]);
    const readSet = await readActivityKeys(client, userId, ids.map((id) => `tag:${id}`));
    return ((tags ?? []) as Row[]).flatMap((t) => {
      const postId = t["post_id"] as string;
      const authorId = live.get(postId);
      const a = authorId ? byAuthor.get(authorId) : undefined;
      if (!authorId || !a) return [];
      const item = firstItem.get(postId);
      const path = item ? ((item["kind"] === "video" ? item["poster_path"] : item["path"]) as string | null) : null;
      const av = (a["avatar_url"] as string | null) ?? null;
      return [{
        key: `tag:${postId}`, read: libraryActivityRead(t["created_at"] as string, readSet.has(`tag:${postId}`)), postId, actorId: authorId,
        actorName: ((a["name"] as string | null) ?? "").trim() || (a["username"] as string | null) || "Someone",
        avatar: av ? (av.startsWith("http") ? av : avatars.get(av) ?? null) : null,
        createdAt: t["created_at"] as string,
        media: path ? signed.get(path) ?? null : null,
        mediaKind: (item?.["kind"] as "photo" | "video" | undefined) ?? null,
      }];
    });
}

/** Unread library-post Activity keys, after the read cutoff, for the shared unread count. */
export async function libraryActivityUnread(client: unknown, userId: string) {
  const [tags, comments] = await Promise.all([tagActivity(client, userId, false).catch(() => []), socialCommentActivity(client, userId, false).catch(() => [])]);
  return unreadLibraryCount([...tags, ...comments]);
}
