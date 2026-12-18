import type { SocialPostView } from "./social-post-types";

/** Lists that already hold full posts: Home, crew feed, own and member profile grids. */
export const POST_LIST_KEYS = ["home-social-posts", "crew-social-posts", "my-social-posts", "member-social-posts"] as const;

function isPost(v: unknown, id: string): v is SocialPostView {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return o["id"] === id && Array.isArray(o["items"]) && typeof o["caption"] === "string" && !!o["author"] && typeof o["author"] === "object";
}

/** Finds a post inside cached list data (plain lists, paged Home entries). Pure. */
export function findPostIn(data: unknown, id: string, depth = 0): SocialPostView | null {
  if (!data || typeof data !== "object" || depth > 5) return null;
  if (Array.isArray(data)) {
    for (const item of data) {
      const hit = findPostIn(item, id, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (isPost(data, id)) return data;
  const o = data as Record<string, unknown>;
  for (const key of ["pages", "entries", "posts", "post"]) {
    const hit = findPostIn(o[key], id, depth + 1);
    if (hit) return hit;
  }
  return null;
}

/** The post as a list already loaded it, so the post page can draw at once. */
export function cachedPost(getQueriesData: (filter: { queryKey: readonly unknown[] }) => [unknown, unknown][], id: string): SocialPostView | undefined {
  for (const key of POST_LIST_KEYS) {
    for (const [, data] of getQueriesData({ queryKey: [key] })) {
      const hit = findPostIn(data, id);
      if (hit) return hit;
    }
  }
  return undefined;
}
