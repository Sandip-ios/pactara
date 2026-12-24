/**
 * Import from Instagram: the hourly limit, as pure rules. The atomic count
 * lives in the database (`claim_instagram_import`); this decides who is
 * counted, what counts, and what the member is told.
 */

export const IMPORT_LIMIT_PER_HOUR = 10;
/** Shown when the limit is reached: "You've imported a lot this hour. Try again in a bit." */
export const IMPORT_LIMITED = { title: "You've imported a lot this hour.", body: "Try again in a bit." } as const;
export const IMPORT_LIMITED_MESSAGE = `${IMPORT_LIMITED.title} ${IMPORT_LIMITED.body}`;

export type ImportCaller = { userId: string | null; ipHash: string | null };

/** Signed-in members are counted by account, signed-out visitors by hashed IP. An unknown IP shares one bucket rather than going uncounted. */
export function importBucket(caller: ImportCaller): string {
  return caller.userId ? `member:${caller.userId}` : `ip:${caller.ipHash || "unknown"}`;
}

/**
 * A reel counts once, when it is first fetched. One that was already imported
 * is served from the cache, and one that was opened but not read yet (a stored
 * scrape with no result) is read from that scrape: neither costs a fetch, so
 * neither counts.
 */
export function countsTowardLimit(cached: { result?: unknown; scrape?: unknown } | null | undefined): boolean {
  return !cached?.result && !cached?.scrape;
}

/** How long a reel's row without a scrape counts as "another request is fetching it right now". */
export const SCRAPE_CLAIM_MS = 120_000;
/** True while someone else's fetch of this reel is still under way; a row with no time on it is free to take. */
export function scrapeInProgress(row: { scrape?: unknown; updated_at?: string | null | undefined } | null | undefined, now: number = Date.now()): boolean {
  if (!row || row.scrape || !row.updated_at) return false;
  const at = Date.parse(row.updated_at);
  return Number.isFinite(at) && now - at < SCRAPE_CLAIM_MS;
}

/** Mirrors the database rule: the import is allowed while fewer than `limit` were started this hour. */
export function underImportLimit(startedThisHour: number, limit: number = IMPORT_LIMIT_PER_HOUR): boolean {
  return startedThisHour < limit;
}

/** The visitor's address from the proxy headers: the hosting edge's header first, then the first forwarded hop. */
export function clientIp(header: (name: string) => string | null | undefined): string | null {
  const direct = header("cf-connecting-ip")?.trim();
  if (direct) return direct;
  const forwarded = header("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return header("x-real-ip")?.trim() || null;
}
