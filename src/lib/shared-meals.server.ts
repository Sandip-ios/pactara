import type { SupabaseClient } from "@supabase/supabase-js";
import { creatorCredit, parseInstagramUrl } from "@/lib/instagram-import";
import { canSeeNutrition, type MealSnapshot } from "@/lib/meals";
import { mealAccess, normalizeMealSnapshot } from "@/lib/meals.server";
import { publicMealContent, type PublicSharedMeal } from "@/lib/meal-share";
import { firstNameOf, isShareCode, makeShareCode, sharedWorkoutOwnerVisible } from "@/lib/workout-share";

type Context = { supabase: SupabaseClient; userId: string };
type MealRow = { id: string; user_id: string; name: string; snapshot: unknown; source_name: string | null; source_url: string | null; source_idea: number | null; updated_at: string };

async function adminClient(): Promise<SupabaseClient> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}

/** The link of one of the member's own meals: made once, then the same link for good. */
export async function ensureMealLink(context: Context, mealId: string): Promise<{ code: string }> {
  const { admin } = await mealAccess(context);
  const { data: meal } = await admin.from("meals").select("id").eq("id", mealId).eq("user_id", context.userId).maybeSingle();
  if (!meal) throw new Error("Meal unavailable");
  const existing = async () => {
    const { data, error } = await admin.from("shared_meals").select("code").eq("meal_id", mealId).maybeSingle();
    if (error) throw new Error("Could not load the link");
    return data?.code as string | undefined;
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    // Also after a refused insert: another tap or device may have made it a moment ago.
    const found = await existing();
    if (found) return { code: found };
    const code = makeShareCode();
    const { error } = await admin.from("shared_meals").insert({ code, meal_id: mealId, owner_id: context.userId });
    if (!error) return { code };
    if (error.code !== "23505") throw new Error("Could not make a link");
  }
  throw new Error("Could not make a link");
}

type Loaded = { row: MealRow; ownerName: string | null; visible: boolean; credit: string | null; meal: PublicSharedMeal };

/**
 * Reads a meal link by its exact code: the meal as it is now, or null when the
 * code is unknown or the meal was deleted. Only `meal` may leave the server.
 */
export async function loadSharedMeal(code: string): Promise<Loaded | null> {
  if (!isShareCode(code)) return null;
  const admin = await adminClient();
  const { data: link, error } = await admin.from("shared_meals").select("meal_id").eq("code", code).maybeSingle();
  if (error) throw new Error("Could not load the link");
  if (!link) return null;
  const { data, error: mealError } = await admin.from("meals").select("id, user_id, name, snapshot, source_name, source_url, source_idea, updated_at").eq("id", link.meal_id).maybeSingle();
  if (mealError) throw new Error("Could not load the meal");
  if (!data) return null;
  const row = data as MealRow;
  const shortcode = row.source_url ? parseInstagramUrl(row.source_url)?.shortcode : undefined;
  const [{ data: owner }, { data: reel }] = await Promise.all([
    admin.from("profiles").select("name, is_private, birthday").eq("id", row.user_id).maybeSingle(),
    shortcode ? admin.from("instagram_imports").select("creator_username, thumbnail_url").eq("shortcode", shortcode).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const visible = !!owner && sharedWorkoutOwnerVisible({ is_private: owner.is_private ?? null, birthday: owner.birthday ?? null });
  const ownerName = visible && owner?.name?.trim() ? firstNameOf(owner.name) : null;
  // An edited import drops the credit on the meal itself; the reel still knows who made it.
  const credit = row.source_url ? creatorCredit(row.source_name) ?? creatorCredit(reel?.creator_username) : null;
  return {
    row,
    ownerName,
    visible,
    credit,
    meal: {
      code,
      name: row.name,
      ownerFirstName: row.source_url ? null : ownerName,
      reel: row.source_url ? { url: row.source_url, credit, cover: (reel?.thumbnail_url as string | null | undefined) ?? null } : null,
      ...publicMealContent(normalizeMealSnapshot(row.snapshot as MealSnapshot)),
      version: (Date.parse(row.updated_at) || 0).toString(36),
    },
  };
}

/** Whether numbers must be kept from this viewer. Unknown counts as under 18, so a failed read never lets one through. */
async function viewerUnder18(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await admin.from("profiles").select("birthday").eq("id", userId).maybeSingle();
  return !!error || !canSeeNutrition((data?.birthday as string | null | undefined) ?? null);
}

/** The signed-in member making this request, or null. Works on a public function, where signing in is optional. */
export async function sharedLinkViewer(): Promise<{ under18: boolean } | null> {
  const { importCaller } = await import("@/lib/instagram-import.server");
  const { userId } = await importCaller();
  return userId ? { under18: await viewerUnder18(await adminClient(), userId) } : null;
}

/** The member's own copy of this meal, whichever way it was saved: this link, "Add to my meals" or the same reel. */
export async function existingMealCopy(admin: SupabaseClient, userId: string, row: Pick<MealRow, "id" | "source_url" | "source_idea">): Promise<string | null> {
  const { data } = await admin.from("meals").select("id").eq("user_id", userId).eq("source_meal_id", row.id).maybeSingle();
  if (data) return data.id as string;
  if (!row.source_url) return null;
  const same = admin.from("meals").select("id").eq("user_id", userId).eq("source_url", row.source_url);
  const { data: reel } = await (row.source_idea == null ? same.is("source_idea", null) : same.eq("source_idea", row.source_idea)).maybeSingle();
  return (reel?.id as string | undefined) ?? null;
}

export type SharedMealStatus = { isOwner: boolean; savedId: string | null; under18: boolean; newVersion: boolean };
export async function sharedMealStatus(userId: string, code: string): Promise<SharedMealStatus> {
  const admin = await adminClient();
  const [found, under18, { data: newVersion }] = await Promise.all([loadSharedMeal(code), viewerUnder18(admin, userId), admin.rpc("is_new_version_user", { _user_id: userId })]);
  const isOwner = found?.row.user_id === userId;
  return { isOwner, savedId: found && !isOwner ? await existingMealCopy(admin, userId, found.row) : null, under18, newVersion: newVersion === true };
}

export type SaveSharedMealResult = { status: "missing" } | { status: "own" | "saved" | "exists"; id: string; name: string };

/**
 * Saves a copy of the shared meal for this member; a second save returns the
 * first copy. A reel's meal keeps its creator and reel. Any other meal is
 * credited to the member who shared it, unless their name may not be shown:
 * then the copy carries nothing about them.
 */
export async function saveSharedMealServer(userId: string, code: string): Promise<SaveSharedMealResult> {
  const found = await loadSharedMeal(code);
  if (!found) return { status: "missing" };
  const { row } = found;
  if (row.user_id === userId) return { status: "own", id: row.id, name: row.name };
  const admin = await adminClient();
  const before = await existingMealCopy(admin, userId, row);
  if (before) return { status: "exists", id: before, name: row.name };
  // Older credits inside the stored meal belong to someone else's copy.
  const { mealId: _meal, fromName: _name, fromUserId: _user, ...snapshot } = row.snapshot as Record<string, unknown>;
  const credit = row.source_url
    ? { source_name: found.credit, source_url: row.source_url, source_idea: row.source_idea }
    : { source_meal_id: row.id, source_name: found.ownerName, source_user_id: found.visible ? row.user_id : null };
  const { data, error } = await admin.from("meals").insert({ user_id: userId, name: row.name, snapshot, ...credit }).select("id").maybeSingle();
  if (error || !data) {
    // Saved from another tap or device a moment ago: that copy stands.
    const raced = error?.code === "23505" ? await existingMealCopy(admin, userId, row) : null;
    if (raced) return { status: "exists", id: raced, name: row.name };
    throw new Error("Couldn't save the meal. Try again.");
  }
  return { status: "saved", id: data.id as string, name: row.name };
}
