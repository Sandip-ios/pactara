import type { SupabaseClient } from "@supabase/supabase-js";
import { GatewayError, streamChatCompletion } from "@lovable.dev/ai-gateway";
import { getRequest } from "@tanstack/react-start/server";
import { foodRelevance, foodWords } from "./food-search";
import { buildSnapshot, canSeeNutrition, type MealFood, type Nutrition } from "./meals";
import {
  FOOD_UNITS,
  creatorCredit,
  importedMealFood,
  isShortcode,
  matchExercise,
  parseInstagramUrl,
  shapeImportResult,
  type ImportFood,
  type ImportResult,
  type ImportView,
} from "./instagram-import";
import { IMPORT_LIMIT_PER_HOUR, clientIp, countsTowardLimit, importBucket, type ImportCaller } from "./import-rate-limit";

/**
 * Server half of "Import from Instagram": the reel is fetched once through
 * Apify, read once by the AI model, and cached by shortcode in
 * `instagram_imports` (service role only), so the same reel is never paid
 * for twice. New imports are limited per hour per member (or per hashed IP
 * when signed out); cached reels and the sheet's preview never count.
 */

export type ImportErrorCode = "invalid_link" | "not_configured" | "not_found" | "unreadable" | "limited" | "failed";
export class ImportError extends Error {
  constructor(public code: ImportErrorCode, message?: string) {
    super(message ?? code);
  }
}

const BUCKET = "instagram-imports";
const MODEL = "google/gemini-3.8-flash";
const ACTOR = "apify~instagram-reel-scraper";

type Scrape = { caption: string; transcript: string; videoUrl: string | null; seconds: number | null };
type Row = { shortcode: string; source_url: string; creator_username: string | null; thumbnail_url: string | null; scrape: Scrape | null; result: ImportResult | null };
/** What the import sheet shows before importing: thumbnail, caption and creator. */
export type ReelPreview = Omit<ImportView, "result">;

async function adminClient(): Promise<SupabaseClient> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function loadRow(admin: SupabaseClient, shortcode: string): Promise<Row | null> {
  const { data, error } = await admin.from("instagram_imports").select("shortcode, source_url, creator_username, thumbnail_url, scrape, result").eq("shortcode", shortcode).maybeSingle();
  if (error) throw new ImportError("failed", error.message);
  return (data as Row | null) ?? null;
}

const preview = (row: Row): ReelPreview => ({ shortcode: row.shortcode, sourceUrl: row.source_url, creator: row.creator_username, thumbnailUrl: row.thumbnail_url, caption: row.scrape?.caption ?? "" });
const view = (row: Row, result: ImportResult): ImportView => ({ ...preview(row), result });

/* ── Apify ─────────────────────────────────────────────────────────── */

async function scrapeReel(url: string): Promise<{ scrape: Scrape; creator: string | null; image: string | null }> {
  const token = process.env["APIFY_API_TOKEN"];
  if (!token) throw new ImportError("not_configured");
  const res = await fetch(`https://api.apify.com/v2/acts/${ACTOR}/run-sync-get-dataset-items`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ username: [url], resultsLimit: 1, includeTranscript: true }),
  });
  if (!res.ok) {
    const body = (await res.text()).slice(0, 500);
    console.error(`[instagram-import] Apify request failed [${res.status}]: ${body}`);
    throw new ImportError(res.status === 401 || res.status === 403 ? "not_configured" : "failed");
  }
  const items = (await res.json()) as unknown;
  const item = (Array.isArray(items) ? items : []).find((i) => i && typeof i === "object" && !("error" in i)) as Record<string, unknown> | undefined;
  if (!item) throw new ImportError("not_found");
  const images = Array.isArray(item["images"]) ? item["images"] : [];
  const seconds = Number(item["videoDuration"]);
  return {
    scrape: {
      caption: str(item["caption"], 4000),
      transcript: str(item["transcript"], 12000),
      videoUrl: str(item["videoUrl"], 2000) || null,
      seconds: Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds) : null,
    },
    creator: creatorCredit(str(item["ownerUsername"], 40))?.slice(1) ?? null,
    image: str(item["displayUrl"], 2000) || str(images[0], 2000) || null,
  };
}

/** Instagram's own image links expire and refuse to load inside other sites, so the thumbnail is copied once into public storage. Returns the storage path. */
async function storeThumbnail(admin: SupabaseClient, shortcode: string, imageUrl: string | null): Promise<string | null> {
  if (!imageUrl || !/^https:\/\//.test(imageUrl)) return null;
  try {
    const res = await fetch(imageUrl);
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) return null;
    const bytes = await res.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > 4_000_000) return null;
    const bucket = await admin.storage.getBucket(BUCKET);
    if (!bucket.data) {
      const created = await admin.storage.createBucket(BUCKET, { public: true, fileSizeLimit: 4_000_000, allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"] });
      if (created.error && !(await admin.storage.getBucket(BUCKET)).data) return null;
    }
    const path = `${shortcode}.jpg`;
    const { error } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: type.split(";")[0] ?? "image/jpeg", upsert: true });
    return error ? null : path;
  } catch (e) {
    console.warn("[instagram-import] thumbnail copy failed", e instanceof Error ? e.message : e);
    return null;
  }
}

/* ── AI ────────────────────────────────────────────────────────────── */

const nullableNumber = { type: ["number", "null"] };
const RESULT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "title", "complete", "missing", "muscles", "exercises", "foods"],
  properties: {
    kind: { type: "string", enum: ["workout", "meal", "unclear"] },
    title: { type: "string" },
    complete: { type: "boolean" },
    missing: { type: "string" },
    muscles: { type: "array", items: { type: "string" } },
    exercises: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "sets", "reps", "notes"],
        properties: { name: { type: "string" }, sets: { type: "integer" }, reps: { type: "string" }, notes: { type: "string" } },
      },
    },
    foods: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "amount", "unit", "grams", "section", "calories", "protein", "carbs", "fat"],
        properties: {
          name: { type: "string" },
          amount: { type: "number" },
          unit: { type: "string", enum: [...FOOD_UNITS] },
          grams: nullableNumber,
          section: { type: "string" },
          calories: nullableNumber,
          protein: nullableNumber,
          carbs: nullableNumber,
          fat: nullableNumber,
        },
      },
    },
  },
} as const;

const SYSTEM = `You turn one Instagram reel into either a workout or a meal for a fitness app. Use everything you are given: the caption, the spoken transcript, and the video (including text shown on screen). Return JSON only.

Rules:
- kind: "workout" when the reel shows exercises to do, "meal" when it shows food to eat (a recipe, one meal, or a full day of eating), otherwise "unclear".
- title: short, 2 to 5 words, no emojis, no creator name. Examples: "Wide back builder", "Lean & muscle day".
- Workout: list every exercise in order with its common gym name (for example "Lat Pulldown", "Dumbbell Bench Press"), sets as a whole number, and reps as short text ("10-12", "10 each", "30 sec"). When sets or reps are not given, use 3 sets and "10-12". notes is one short cue from the reel or "". muscles: up to 3 main muscle groups, one word each (Back, Chest, Legs, Glutes, Shoulders, Arms, Core).
- Meal: ONE meal made of foods. For each food give a plain name, amount and unit (g, oz, ml, cup, tbsp, tsp, piece, slice, scoop or serving), grams (your best estimate of the weight of that whole amount, or null), and estimated calories, protein, carbs and fat for that whole amount (null only when you truly cannot estimate). When the reel shows a full day of eating, set section on each food to the part of the day it belongs to (Breakfast, Lunch, Snack, Dinner, or the reel's own labels such as "Meal 1"); otherwise section is "".
- Never invent foods or exercises that are not in the reel.
- complete: false when part of the workout or day is clearly referenced but you could not read it (for example "full plan in the video" with nothing legible). missing: one short plain sentence saying what is missing, or "".
- For a meal leave muscles and exercises empty; for a workout leave foods empty.`;

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } } | { type: "video_url"; video_url: { url: string } };

/** One streamed model call; the answer is the concatenated JSON text. */
async function askModel(parts: Part[]): Promise<unknown> {
  const stream = await streamChatCompletion({
    model: MODEL,
    messages: [{ role: "system", content: SYSTEM }, { role: "user", content: parts }],
    response_format: { type: "json_schema", json_schema: { name: "reel_import", strict: true, schema: RESULT_SCHEMA } },
  });
  let out = "";
  for await (const event of stream) {
    if ("choices" in event) out += event.choices[0]?.delta?.content ?? "";
  }
  try {
    return JSON.parse(out.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new ImportError("unreadable", "The model did not return JSON");
  }
}

const MAX_INLINE_VIDEO = 12_000_000;

/** The reel's bytes as a data URL, for when the model cannot fetch Instagram's link itself. Small reels only: server memory is limited. */
async function inlineVideo(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    const size = Number(res.headers.get("content-length") ?? 0);
    if (!res.ok || !size || size > MAX_INLINE_VIDEO) return null;
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > MAX_INLINE_VIDEO) return null;
    const { Buffer } = await import("node:buffer");
    return `data:video/mp4;base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}

/** Out of credits, rate limited or not allowed: another call would fail the same way. */
const terminal = (e: unknown) => e instanceof GatewayError && [401, 402, 403, 429].includes(e.httpStatus ?? 0);

async function analyzeReel(row: Row, thumbnailPublicUrl: string | null): Promise<unknown> {
  const s = row.scrape;
  const brief: Part = {
    type: "text",
    text: [`Creator: @${row.creator_username ?? "unknown"}`, `Caption:\n${s?.caption || "(none)"}`, `Transcript:\n${s?.transcript || "(none)"}`].join("\n\n"),
  };
  if (s?.videoUrl) {
    // 1) Let the model fetch the video. 2) If it cannot, send a small reel inline. 3) Otherwise read caption, transcript and cover.
    for (const source of [async () => s.videoUrl, () => inlineVideo(s.videoUrl ?? "")]) {
      try {
        const url = await source();
        if (url) return await askModel([brief, { type: "video_url", video_url: { url } }]);
      } catch (e) {
        if (terminal(e)) throw e;
        console.warn("[instagram-import] video pass failed", e instanceof GatewayError ? `${e.code} ${e.httpStatus ?? ""}` : e instanceof Error ? e.message : "");
      }
    }
  }
  return askModel(thumbnailPublicUrl ? [brief, { type: "image_url", image_url: { url: thumbnailPublicUrl } }] : [brief]);
}

/* ── Matching and nutrition ────────────────────────────────────────── */

type LibraryRow = { id: string; name: string; image_start: string | null; primary_muscles: string[] | null };

async function matchLibrary(admin: SupabaseClient, result: ImportResult): Promise<ImportResult> {
  if (result.kind !== "workout") return result;
  const { data } = await admin.from("exercises").select("id, name, image_start, primary_muscles").is("owner_id", null).order("name").range(0, 2999);
  const library = (data ?? []) as LibraryRow[];
  return {
    ...result,
    exercises: result.exercises.map((e) => {
      const hit = matchExercise(e.name, library);
      return hit ? { ...e, name: hit.name, exerciseId: hit.id, image: hit.image_start, primary: hit.primary_muscles ?? [] } : e;
    }),
  };
}

/** Where a shared food from the food database clearly is the same food, its numbers replace the model's estimate. */
async function refineNutrition(admin: SupabaseClient, result: ImportResult): Promise<ImportResult> {
  if (result.kind !== "meal") return result;
  const foods = await Promise.all(result.foods.map(async (f): Promise<ImportFood> => {
    const word = foodWords(f.name)[0];
    if (!word || !f.grams) return f;
    try {
      const { data } = await admin.from("meal_foods").select("name, nutrition").is("owner_id", null).ilike("name", `%${word}%`).limit(150);
      const best = ((data ?? []) as { name: string; nutrition: Nutrition | null }[])
        .map((r) => ({ r, rel: foodRelevance(r.name.split(" · ")[0] ?? r.name, f.name) }))
        .filter((x) => x.rel.match && x.rel.score <= 1 && x.r.nutrition?.calories != null && !x.r.name.includes(" · "))
        .sort((a, b) => a.rel.score - b.rel.score)[0];
      if (!best?.r.nutrition) return f;
      const n = best.r.nutrition;
      const scale = (v: number | null) => (v == null ? null : Math.round(((v * (f.grams ?? 0)) / 100) * 10) / 10);
      return { ...f, nutrition: { calories: scale(n.calories), protein: scale(n.protein), carbs: scale(n.carbs), fat: scale(n.fat) } };
    } catch {
      return f;
    }
  }));
  return { ...result, foods };
}

function publicThumbUrl(path: string | null): string | null {
  const base = process.env["SUPABASE_URL"];
  return path && base && !/127\.0\.0\.1|localhost/.test(base) ? `${base}/storage/v1/object/public/${BUCKET}/${path}` : null;
}

/* ── Entry points ──────────────────────────────────────────────────── */

/** Who is importing: the signed-in member when the request carries a valid session, otherwise the visitor's hashed IP. */
export async function importCaller(): Promise<ImportCaller> {
  const headers = getRequest()?.headers;
  const header = (name: string) => headers?.get(name) ?? null;
  const token = (header("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (token.split(".").length === 3) {
    try {
      const { data } = await (await adminClient()).auth.getClaims(token);
      const sub = data?.claims?.sub;
      if (typeof sub === "string" && sub) return { userId: sub, ipHash: null };
    } catch {
      /* not a valid session: counted by IP below */
    }
  }
  const ip = clientIp(header);
  if (!ip) return { userId: null, ipHash: null };
  // Salted with a server-only value so the stored code can't be turned back into an address.
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ip}|${process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? ""}`));
  return { userId: null, ipHash: [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40) };
}

/** One atomic count per new import; refuses past the hourly limit. */
async function claimImport(admin: SupabaseClient, caller: ImportCaller): Promise<void> {
  const { data, error } = await admin.rpc("claim_instagram_import", { _bucket: importBucket(caller), _limit: IMPORT_LIMIT_PER_HOUR });
  if (error) throw new ImportError("failed", error.message);
  if (data !== true) throw new ImportError("limited");
}

async function ensureScraped(admin: SupabaseClient, link: { shortcode: string; url: string }, cached: Row | null): Promise<Row> {
  if (cached?.scrape) return cached;
  const { scrape, creator, image } = await scrapeReel(link.url);
  const thumbnail = await storeThumbnail(admin, link.shortcode, image);
  const row = { shortcode: link.shortcode, source_url: link.url, creator_username: creator, thumbnail_url: thumbnail, scrape, updated_at: new Date().toISOString() };
  const { error } = await admin.from("instagram_imports").upsert(row, { onConflict: "shortcode" });
  if (error) throw new ImportError("failed", error.message);
  return { ...row, result: cached?.result ?? null };
}

/** The sheet's "Copied link" card: only what an earlier import already cached. Never fetches the reel, so it costs nothing and never counts toward the limit. */
export async function previewReel(url: string): Promise<ReelPreview | null> {
  const link = parseInstagramUrl(url);
  if (!link) throw new ImportError("invalid_link");
  const row = await loadRow(await adminClient(), link.shortcode);
  return row ? preview(row) : null;
}

/** The whole import: fetch (or reuse) the reel, read it, match it, cache it. Only a reel that isn't cached yet counts toward the hourly limit. */
export async function importReel(url: string, caller: ImportCaller): Promise<ImportView> {
  const link = parseInstagramUrl(url);
  if (!link) throw new ImportError("invalid_link");
  const admin = await adminClient();
  const cached = await loadRow(admin, link.shortcode);
  if (cached?.result) return view(cached, cached.result);
  // Nothing can be fetched without the key, so that never uses up someone's hour.
  if (!cached?.scrape && !process.env["APIFY_API_TOKEN"]) throw new ImportError("not_configured");
  if (countsTowardLimit(cached)) await claimImport(admin, caller);
  const row = await ensureScraped(admin, link, cached);
  if (row.result) return view(row, row.result);
  const raw = await analyzeReel(row, publicThumbUrl(row.thumbnail_url));
  const result = await refineNutrition(admin, await matchLibrary(admin, shapeImportResult(raw)));
  const { error } = await admin.from("instagram_imports").update({ result, updated_at: new Date().toISOString() }).eq("shortcode", link.shortcode);
  if (error) console.error("[instagram-import] caching the result failed", error.message);
  return view(row, result);
}

/** A finished import by shortcode; a member's screenshot-completed version wins for that member. */
export async function loadImport(shortcode: string, userId: string | null): Promise<ImportView | null> {
  if (!isShortcode(shortcode)) return null;
  const admin = await adminClient();
  const row = await loadRow(admin, shortcode);
  if (!row?.result) return null;
  if (userId) {
    const { data } = await admin.from("instagram_import_fills").select("result").eq("shortcode", shortcode).eq("user_id", userId).maybeSingle();
    if (data?.result) return view(row, data.result as ImportResult);
  }
  return view(row, row.result);
}

const IMAGE_DATA_URL = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const MAX_SCREENSHOT_CHARS = 6_000_000;
export function validScreenshot(v: unknown): v is string {
  return typeof v === "string" && v.length <= MAX_SCREENSHOT_CHARS && IMAGE_DATA_URL.test(v);
}

/** Screenshots fallback: the partial result plus up to 3 screenshots go back to the model, and the completed version is kept for this member only. */
export async function fillFromScreenshots(userId: string, shortcode: string, images: string[]): Promise<ImportView> {
  const admin = await adminClient();
  const row = await loadRow(admin, shortcode);
  if (!row?.result || row.result.kind === "unclear") throw new ImportError("not_found");
  const partial = row.result;
  const raw = await askModel([
    {
      type: "text",
      text: `This reel was already read once, but part of it was missing (${partial.missing || "some of it was only on screen"}). Here is what was found so far as JSON:\n${JSON.stringify({ kind: partial.kind, title: partial.title, muscles: partial.muscles, exercises: partial.exercises.map(({ name, sets, reps, notes }) => ({ name, sets, reps, notes: notes ?? "" })), foods: partial.foods.map((f) => ({ name: f.name, amount: f.amount, unit: f.unit, grams: f.grams, section: f.section ?? "", ...f.nutrition })) })}\n\nThe attached screenshots show the missing part. Return the full, merged result: keep what was found, add what the screenshots show, keep the same kind and title, and set complete to true unless something is still clearly missing.`,
    },
    ...images.slice(0, 3).map((url): Part => ({ type: "image_url", image_url: { url } })),
  ]);
  const shaped = shapeImportResult(raw);
  // Screenshots can only complete the same kind of import, never swap it.
  if (shaped.kind !== partial.kind) throw new ImportError("unreadable");
  const result = await refineNutrition(admin, await matchLibrary(admin, { ...shaped, title: partial.title }));
  const { error } = await admin.from("instagram_import_fills").upsert({ shortcode, user_id: userId, result }, { onConflict: "shortcode,user_id" });
  if (error) throw new ImportError("failed", error.message);
  return view(row, result);
}

/* ── Saving ────────────────────────────────────────────────────────── */

type Ctx = { supabase: SupabaseClient; userId: string };
export type SaveImportResult = { status: "saved" | "exists"; kind: "workout" | "meal"; id: string } | { status: "missing" | "unclear" };

const MUSCLE_KEY: Record<string, string> = { back: "back", chest: "chest", legs: "quads", quads: "quads", glutes: "glutes", shoulders: "shoulders", arms: "biceps", biceps: "biceps", triceps: "triceps", core: "abs", abs: "abs", hamstrings: "hamstrings", calves: "calves" };

async function saveWorkout(ctx: Ctx, v: ImportView): Promise<SaveImportResult> {
  const { supabase, userId } = ctx;
  const existing = await supabase.from("workouts").select("id").eq("user_id", userId).eq("source_url", v.sourceUrl).maybeSingle();
  if (existing.data?.id) return { status: "exists", kind: "workout", id: existing.data.id as string };
  // Exercises the library doesn't have become the member's own exercises (initials tile), once per name.
  const unmatched = [...new Set(v.result.exercises.filter((e) => !e.exerciseId).map((e) => e.name))];
  const own = new Map<string, string>();
  if (unmatched.length) {
    const { data: mine } = await supabase.from("exercises").select("id, name").eq("owner_id", userId).in("name", unmatched);
    for (const m of mine ?? []) own.set(String(m.name).toLowerCase(), m.id as string);
    const fresh = unmatched.filter((n) => !own.has(n.toLowerCase()));
    if (fresh.length) {
      const muscle = MUSCLE_KEY[(v.result.muscles[0] ?? "").toLowerCase()] ?? "abs";
      const { data: made, error } = await supabase.from("exercises").insert(fresh.map((name) => ({ name, primary_muscles: [muscle], equipment: "other", log_type: "reps", owner_id: userId, source: "custom" }))).select("id, name");
      if (error) throw new Error(error.message);
      for (const m of made ?? []) own.set(String(m.name).toLowerCase(), m.id as string);
    }
  }
  const exercises = v.result.exercises.flatMap((e) => {
    const exerciseId = e.exerciseId ?? own.get(e.name.toLowerCase());
    return exerciseId ? [{ exerciseId, sets: e.sets, ...(e.reps ? { reps: e.reps } : {}), ...(e.notes ? { tip: e.notes } : {}) }] : [];
  });
  if (!exercises.length) return { status: "unclear" };
  const base = { user_id: userId, exercises, source_name: creatorCredit(v.creator), source_url: v.sourceUrl };
  let saved = await supabase.from("workouts").insert({ ...base, name: v.result.title.slice(0, 60) }).select("id").maybeSingle();
  if (saved.error?.code === "23505") {
    const again = await supabase.from("workouts").select("id").eq("user_id", userId).eq("source_url", v.sourceUrl).maybeSingle();
    if (again.data?.id) return { status: "exists", kind: "workout", id: again.data.id as string };
  }
  // A title the word filter refuses must not block the save.
  if (saved.error) saved = await supabase.from("workouts").insert({ ...base, name: "Imported workout" }).select("id").maybeSingle();
  if (saved.error || !saved.data) throw new Error(saved.error?.message ?? "Could not save");
  return { status: "saved", kind: "workout", id: saved.data.id as string };
}

async function saveMeal(ctx: Ctx, v: ImportView): Promise<SaveImportResult> {
  const { mealAccess } = await import("./meals.server");
  const { admin, under18 } = await mealAccess(ctx);
  const existing = await admin.from("meals").select("id").eq("user_id", ctx.userId).eq("source_url", v.sourceUrl).maybeSingle();
  if (existing.data?.id) return { status: "exists", kind: "meal", id: existing.data.id as string };
  const built = v.result.foods.map((f) => importedMealFood(f, { key: crypto.randomUUID(), foodId: `own:${crypto.randomUUID()}` }, under18));
  const foods: MealFood[] = built.map((b) => b.food);
  const { error: foodError } = await admin.from("meal_foods").insert(built.map((b) => ({ id: b.food.foodId, owner_id: ctx.userId, name: b.food.name, portions: JSON.parse(JSON.stringify(b.food.portions)), nutrition: JSON.parse(JSON.stringify(b.per100)) })));
  if (foodError) throw new Error("Could not save foods");
  const insert = (title: string) =>
    admin.from("meals").insert({ user_id: ctx.userId, name: title, snapshot: JSON.parse(JSON.stringify(buildSnapshot(title, null, foods, null))), source_name: creatorCredit(v.creator), source_url: v.sourceUrl }).select("id").maybeSingle();
  let saved = await insert(v.result.title.slice(0, 60));
  if (saved.error?.code === "23505") {
    const again = await admin.from("meals").select("id").eq("user_id", ctx.userId).eq("source_url", v.sourceUrl).maybeSingle();
    if (again.data?.id) {
      await admin.from("meal_foods").delete().in("id", foods.map((f) => f.foodId)).eq("owner_id", ctx.userId);
      return { status: "exists", kind: "meal", id: again.data.id as string };
    }
  }
  if (saved.error) saved = await insert("Imported meal");
  if (saved.error || !saved.data) {
    await admin.from("meal_foods").delete().in("id", foods.map((f) => f.foodId)).eq("owner_id", ctx.userId);
    throw new Error("Couldn't save the meal. Try again.");
  }
  return { status: "saved", kind: "meal", id: saved.data.id as string };
}

/** Creates a normal workout or meal owned by the member, credited to "@creator" with the reel link. Saving the same reel twice returns the first copy. */
export async function saveImportServer(ctx: Ctx, shortcode: string): Promise<SaveImportResult> {
  const v = await loadImport(shortcode, ctx.userId);
  if (!v) return { status: "missing" };
  if (v.result.kind === "workout") return saveWorkout(ctx, v);
  if (v.result.kind === "meal") return saveMeal(ctx, v);
  return { status: "unclear" };
}

/** Whether calorie and macro numbers may be shown to this member (never under 18). */
export async function viewerUnder18(ctx: Ctx): Promise<boolean> {
  const { data } = await ctx.supabase.rpc("get_my_app_prefs");
  const pref = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  return !canSeeNutrition((pref?.["birthday"] as string | null) ?? null);
}
