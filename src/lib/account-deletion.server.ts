import type { SupabaseClient } from "@supabase/supabase-js";

const PAGE_SIZE = 1000;
const REMOVE_BATCH = 100;

type StorageEntry = { id: string | null; name: string };
type Logger = Pick<Console, "error">;

/** Every current upload convention: avatars/posts use <uid>/..., while crew
 * media uses <crew>/<uid>/... or <crew>/<uid>-checkin|thought|comment-... .
 * Matching the same two leading segments in every bucket also covers future
 * user-keyed uploads without risking unrelated nested catalog assets.
 */
export function storagePathBelongsToUser(name: string, userId: string): boolean {
  const [first = "", second = ""] = name.split("/");
  return first === userId || first.startsWith(`${userId}-`) || second === userId || second.startsWith(`${userId}-`);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Recursively list one bucket and return only this member's object paths. */
export async function ownedStoragePaths(
  bucket: ReturnType<SupabaseClient["storage"]["from"]>,
  userId: string,
  prefix = "",
): Promise<string[]> {
  const owned: string[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await bucket.list(prefix || undefined, {
      limit: PAGE_SIZE,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw error;
    const entries = (data ?? []) as StorageEntry[];
    for (const entry of entries) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) owned.push(...await ownedStoragePaths(bucket, userId, path));
      else if (storagePathBelongsToUser(path, userId)) owned.push(path);
    }
    if (entries.length < PAGE_SIZE) return owned;
  }
}

/**
 * Best-effort, idempotent cleanup before auth deletion. Every failure is
 * logged and isolated so media/storage trouble never strands the account.
 */
export async function deleteAccountArtifacts(
  admin: SupabaseClient,
  userId: string,
  logger: Logger = console,
): Promise<void> {
  try {
    const { data: buckets, error } = await admin.storage.listBuckets();
    if (error) throw error;
    for (const bucket of buckets ?? []) {
      try {
        const paths = await ownedStoragePaths(admin.storage.from(bucket.id), userId);
        for (let index = 0; index < paths.length; index += REMOVE_BATCH) {
          const batch = paths.slice(index, index + REMOVE_BATCH);
          const { error: removeError } = await admin.storage.from(bucket.id).remove(batch);
          if (removeError) throw removeError;
        }
      } catch (cleanupError) {
        logger.error(`[account-delete] storage cleanup failed in ${bucket.id}: ${errorMessage(cleanupError)}`);
      }
    }
  } catch (cleanupError) {
    logger.error(`[account-delete] could not list storage buckets: ${errorMessage(cleanupError)}`);
  }

  // hidden_posts and widget_tokens have no auth-user cascade. crew_join_requests currently has
  // one, but deleting explicitly also covers old rows and older environments.
  for (const [table, column] of [["hidden_posts", "user_id"], ["crew_join_requests", "requester_id"], ["widget_tokens", "user_id"]] as const) {
    try {
      const { error } = await admin.from(table).delete().eq(column, userId);
      if (error) throw error;
    } catch (cleanupError) {
      logger.error(`[account-delete] ${table} cleanup failed: ${errorMessage(cleanupError)}`);
    }
  }
}
