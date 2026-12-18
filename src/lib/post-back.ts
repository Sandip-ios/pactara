/**
 * Where Back on a post page goes, and how links into /post/<id> carry their
 * origin. Pure, so the rule stays testable: history first, then the `from`
 * the link carried, then Home.
 */
export const POST_BACK_FALLBACK = "/home";

const NOT_POST_IDS = new Set(["new", "edit", "compose", "share-workout"]);

function pathOf(href: string): string {
  return href.split(/[?#]/)[0] ?? "";
}

/** True for /post and anything under it. */
function isUnderPost(path: string): boolean {
  return path === "/post" || path.startsWith("/post/");
}

/** A `from` we are willing to navigate to: an internal path that is not a post page. */
export function safePostOrigin(from: unknown): string | null {
  if (typeof from !== "string" || from.length === 0 || from.length > 500) return null;
  if (!from.startsWith("/") || from.startsWith("//")) return null;
  // Backslashes and control characters can be read as another host by browsers.
  if (/[\\\u0000-\u001f\u007f]/.test(from)) return null;
  if (isUnderPost(pathOf(from))) return null;
  return from;
}

export type PostBackTarget = { kind: "history" } | { kind: "go"; href: string };

/** Back (and after deleting the post): the screen it was opened from. */
export function postBackTarget(o: { canGoBack: boolean; from: unknown }): PostBackTarget {
  if (o.canGoBack) return { kind: "history" };
  return { kind: "go", href: safePostOrigin(o.from) ?? POST_BACK_FALLBACK };
}

/** The current screen as an origin; a post page hands on the origin it was given. */
export function postOrigin(pathname: string, searchStr: string): string | null {
  if (isUnderPost(pathname)) return safePostOrigin(new URLSearchParams(searchStr).get("from"));
  const search = searchStr && !searchStr.startsWith("?") ? `?${searchStr}` : searchStr;
  return safePostOrigin(`${pathname}${search}`);
}

/** Adds `from` to a link that opens one post; every other link is returned as is. */
export function withPostFrom(href: string, origin: string | null | undefined): string {
  const safe = safePostOrigin(origin);
  if (!safe) return href;
  const [beforeHash = "", hash] = href.split("#");
  const [path = "", query = ""] = beforeHash.split("?");
  const m = /^\/post\/([^/]+)$/.exec(path);
  if (!m || NOT_POST_IDS.has(m[1] ?? "")) return href;
  const params = new URLSearchParams(query);
  if (params.has("from")) return href;
  params.set("from", safe);
  return `${path}?${params.toString()}${hash !== undefined ? `#${hash}` : ""}`;
}
