import type { SupabaseClient } from "@supabase/supabase-js";
import { GatewayError, streamChatCompletion } from "@lovable.dev/ai-gateway";
import { getRequest } from "@tanstack/react-start/server";
import { foodRelevance, foodWords } from "./food-search";
import { buildSnapshot, canSeeNutrition, type Food, type MealFood } from "./meals";
import {
  FOOD_UNITS,
  IMPORT_RESULT_VERSION,
  isCurrentImportResult,
  creatorCredit,
  importedMealFood,
  isShortcode,
  matchExercise,
  dayTitle,
  mapImportExercises,
  retitleDays,
  workoutsToSave,
  mealsToSave,
  isMealIdeas,
  parseInstagramUrl,
  pickLookupFood,
  shapeImportResult,
  withLookupNutrition,
  type ImportFood,
  type ImportIdeaFood,
  type ImportResult,
  type ImportView,
} from "./instagram-import";
import { IMPORT_LIMIT_PER_HOUR, clientIp, countsTowardLimit, importBucket, type ImportCaller } from "./import-rate-limit";

/**
 * Server half of "Import from Instagram": the reel is fetched once through
 * Apify, read once by the AI model (which only names what is in it), given
 * its calories and macros from the food database, and cached by shortcode in
 * `instagram_imports` (service role only). Older results are re-read using
 * the stored scrape when present. New imports are limited per hour per member
 * (or per hashed IP when signed out); cache refreshes and previews never count.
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
  required: ["kind", "title", "complete", "missing", "muscles", "days", "exercises", "foods", "mealIdeas"],
  properties: {
    kind: { type: "string", enum: ["workout", "meal", "unclear"] },
    title: { type: "string" },
    complete: { type: "boolean" },
    missing: { type: "string" },
    muscles: { type: "array", items: { type: "string" } },
    days: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["number", "focus"], properties: { number: { type: "integer" }, focus: { type: "string" } } },
    },
    exercises: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["day", "name", "equipment", "sets", "reps", "notes"],
        properties: {
          day: { type: "integer" },
          name: { type: "string" },
          equipment: { type: "string", enum: ["barbell", "dumbbell", "kettlebell", "cable", "machine", "smith machine", "band", "bodyweight", ""] },
          sets: { type: "integer" },
          reps: { type: "string" },
          notes: { type: "string" },
        },
      },
    },
    foods: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "lookup", "amount", "unit", "grams", "section"],
        properties: {
          name: { type: "string" },
          lookup: { type: "string" },
          amount: { type: "number" },
          unit: { type: "string", enum: [...FOOD_UNITS] },
          grams: nullableNumber,
          section: { type: "string" },
        },
      },
    },
    mealIdeas: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "emoji", "foods"],
        properties: {
          title: { type: "string" },
          emoji: { type: "string" },
          foods: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "lookup", "amount", "unit", "grams", "estimated"],
              properties: {
                name: { type: "string" },
                lookup: { type: "string" },
                amount: { type: "number" },
                unit: { type: "string", enum: [...FOOD_UNITS] },
                grams: nullableNumber,
                estimated: { type: "boolean" },
              },
            },
          },
        },
      },
    },
  },
} as const;

const SYSTEM = `You turn one Instagram reel into either a workout or a meal for a fitness app. Use everything you are given: the caption, the spoken transcript, and the video (including text shown on screen). Return JSON only.

Rules:
- kind: "workout" when the reel shows exercises to do, "meal" when it shows food to eat (a recipe, one meal, a full day of eating, or a set of separate meal ideas), otherwise "unclear".
- title: short, 2 to 5 words, no emojis, no creator name. Examples: "Wide back builder", "Lean & muscle day".
- Workout: list every exercise in order with its common gym name (for example "Lat Pulldown", "Dumbbell Bench Press"), sets as a whole number, and reps as short text ("10-12", "10 each", "30 sec"). When sets or reps are not given, use 3 sets and "10-12". equipment is what the exercise is done with in the reel (barbell, dumbbell, kettlebell, cable, machine, smith machine, band or bodyweight), or "" when you cannot tell; put it in the name too when the reel says it. notes is one short cue from the reel or "". muscles: up to 3 main muscle groups, one word each (Back, Chest, Legs, Glutes, Shoulders, Arms, Core).
- Days: when the reel splits the workout into separate days or sessions ("Day 1 / Day 2", "Session A / B", "Workout 1 / 2", "Monday / Thursday"), keep them apart: number them 1, 2, 3 in the reel's order, set day on each exercise to the day it belongs to, and list each one in days with its number and a short focus of 1 to 3 words for what that day trains ("Quads", "Hamstrings & Glutes"). The title is then the name of the whole routine, without a day. When the reel is one workout (supersets, circuits and rounds are still one workout), day is 1 on every exercise and days is empty. For a meal days is empty.
- A meal reel is one of three shapes. (1) One meal or recipe: list it in foods, section "" on every food, mealIdeas empty. (2) A full day of eating ("what I eat in a day", "full day of eating", a day's meals that add up to one day's total): still ONE meal in foods, with section set on each food, mealIdeas empty. (3) Meal ideas: the reel presents two or more separate, independent meals to choose from or rotate through, not one day's intake ("my food rotation", "5 high protein dinners", "meals I eat on repeat", several different plates shown one after another): leave foods empty and list each meal in mealIdeas, in the reel's order. Use shape 3 only when the meals stand on their own; when in doubt between 2 and 3, a reel that walks through one day (breakfast, then lunch, then dinner) is shape 2.
- Meal ideas: for each meal give title (the dish in 2 to 5 plain words, for example "Steak & veggies", "Wild salmon tacos"), emoji (one food emoji that fits that meal) and its foods with name, lookup, amount, unit and grams as described for a meal below. When the reel states or shows an amount, use it and set estimated to false. When the reel shows the plate but not the portion, estimate a typical single-serving portion from what is visible, always give grams for it, and set estimated to true. The title of the result is then a name for the whole set ("Healthy food rotation").
- Meal: ONE meal made of foods. For each food give: name (plain, as the reel calls it); amount and unit exactly as the reel gives them (g, oz, ml, cup, tbsp, tsp, piece, slice, scoop or serving; write fractions as decimals, so half a cup is 0.5 cup); grams (the weight of that whole amount when the reel states it or it converts reliably, otherwise null); and lookup (the food as a nutrition database lists it: 1 to 4 plain lower-case words, no brand, no flavour, no amount, for example "chicken breast", "white rice", "egg white", "whey protein"). Keep in lookup only what changes the numbers: the fat level ("nonfat greek yogurt", "whole milk"); for ground meat the nearest of 70, 75, 80, 85, 90, 93, 95 or 97 percent lean ("ground beef 95% lean"); and "dry" for cereals and grains weighed uncooked ("cream of rice dry"). Use "whey protein" for any whey powder. Do not give calories or macros: they are looked up afterwards. When the reel shows a full day of eating, set section on each food to the part of the day it belongs to (Breakfast, Lunch, Snack, Dinner, or the reel's own labels such as "Meal 1"); otherwise section is "".
- Never invent foods or exercises that are not in the reel.
- complete: false when part of the workout or day is clearly referenced but you could not read it (for example "full plan in the video" with nothing legible). missing: one short plain sentence saying what is missing, or "".
- For a meal leave muscles and exercises empty; for a workout leave foods and mealIdeas empty.`;

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } } | { type: "video_url"; video_url: { url: string } };

type Ask = { system: string; name: string; schema: Record<string, unknown> };
const READ_REEL: Ask = { system: SYSTEM, name: "reel_import", schema: RESULT_SCHEMA };

/** One streamed model call at temperature 0, so the same reel reads the same way; the answer is the concatenated JSON text. */
async function askModel(parts: Part[], ask: Ask = READ_REEL): Promise<unknown> {
  const stream = await streamChatCompletion({
    model: MODEL,
    temperature: 0,
    messages: [{ role: "system", content: ask.system }, { role: "user", content: parts }],
    response_format: { type: "json_schema", json_schema: { name: ask.name, strict: true, schema: ask.schema } },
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

const MAX_INLINE_VIDEO = 20_000_000;
const VIDEO_TIMEOUT_MS = 20_000;
const mb = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

/**
 * The reel's bytes as a data URL: the model cannot fetch Instagram's link
 * itself. Stops at 20 MB (server memory is limited) and after 20 seconds.
 * Returns why it gave up otherwise; the link is never logged (it is signed).
 */
async function inlineVideo(url: string): Promise<{ dataUrl: string; bytes: number } | { skipped: string }> {
  if (!/^https:\/\//.test(url)) return { skipped: "no video link" };
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(VIDEO_TIMEOUT_MS) });
    if (!res.ok || !res.body) return { skipped: `download status ${res.status}` };
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > MAX_INLINE_VIDEO) {
      await res.body.cancel();
      return { skipped: `too big (${mb(declared)})` };
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_INLINE_VIDEO) {
        await reader.cancel();
        return { skipped: `too big (over ${mb(MAX_INLINE_VIDEO)})` };
      }
      chunks.push(value);
    }
    if (!size) return { skipped: "empty download" };
    const { Buffer } = await import("node:buffer");
    const type = (res.headers.get("content-type") ?? "").split(";")[0]?.trim();
    return { dataUrl: `data:${type?.startsWith("video/") ? type : "video/mp4"};base64,${Buffer.concat(chunks).toString("base64")}`, bytes: size };
  } catch (e) {
    return { skipped: e instanceof Error && e.name === "TimeoutError" ? "download timed out" : "download failed" };
  }
}

/** Out of credits, rate limited or not allowed: another call would fail the same way. */
const terminal = (e: unknown) => e instanceof GatewayError && [401, 402, 403, 429].includes(e.httpStatus ?? 0);

/** Reads the reel: the video itself when it can be downloaded and sent inline, otherwise caption, transcript and cover. */
async function analyzeReel(row: Row, thumbnailPublicUrl: string | null): Promise<{ raw: unknown; read: "video" | "text" }> {
  const s = row.scrape;
  const brief: Part = {
    type: "text",
    text: [`Creator: @${row.creator_username ?? "unknown"}`, `Caption:\n${s?.caption || "(none)"}`, `Transcript:\n${s?.transcript || "(none)"}`].join("\n\n"),
  };
  let why = "no video link";
  if (s?.videoUrl) {
    const video = await inlineVideo(s.videoUrl);
    if ("dataUrl" in video) {
      try {
        const raw = await askModel([brief, { type: "video_url", video_url: { url: video.dataUrl } }]);
        console.log(`[instagram-import] ${row.shortcode} read from: video sent inline (${mb(video.bytes)})`);
        return { raw, read: "video" };
      } catch (e) {
        if (terminal(e)) throw e;
        why = `model refused the video (${e instanceof GatewayError ? `${e.code} ${e.httpStatus ?? ""}`.trim() : e instanceof Error ? e.message : "error"})`;
      }
    } else why = video.skipped;
  }
  const raw = await askModel(thumbnailPublicUrl ? [brief, { type: "image_url", image_url: { url: thumbnailPublicUrl } }] : [brief]);
  console.log(`[instagram-import] ${row.shortcode} read from: caption, transcript${thumbnailPublicUrl ? " and cover" : ""} (${why})`);
  return { raw, read: "text" };
}

/* ── Matching and nutrition ────────────────────────────────────────── */

type LibraryRow = { id: string; name: string; equipment: string | null; image_start: string | null; primary_muscles: string[] | null };

async function matchLibrary(admin: SupabaseClient, result: ImportResult): Promise<ImportResult> {
  if (result.kind !== "workout") return result;
  const { data } = await admin.from("exercises").select("id, name, equipment, image_start, primary_muscles").is("owner_id", null).order("name").range(0, 2999);
  const library = (data ?? []) as LibraryRow[];
  return mapImportExercises(result, (e) => {
      const hit = matchExercise(e.name, library, { equipment: e.equipment, muscles: result.muscles });
      return hit ? { ...e, name: hit.name, exerciseId: hit.id, image: hit.image_start, primary: hit.primary_muscles ?? [] } : e;
  });
}

/* Nutrition: the numbers come from the food database the meal builder searches (USDA FoodData Central), computed from each food's weight. */

const LOOKUP_TIMEOUT_MS = 8000;
const LOOKUPS_AT_ONCE = 4;

/** Shared foods already saved from earlier searches: the stand-in when a live search is refused or fails. */
async function savedFoods(admin: SupabaseClient, term: string): Promise<Food[]> {
  const word = foodWords(term)[0];
  if (!word) return [];
  const { data } = await admin.from("meal_foods").select("id, name, portions, nutrition").is("owner_id", null).ilike("name", `%${word}%`).order("id").limit(150);
  return ((data ?? []) as Pick<Food, "id" | "name" | "portions" | "nutrition">[])
    .map((r) => ({ r, rel: foodRelevance(r.name.split(" · ")[0] ?? r.name, term) }))
    .filter((x) => x.rel.match && x.rel.score <= 1)
    .sort((a, b) => a.rel.score - b.rel.score || a.r.id.localeCompare(b.r.id))
    .map(({ r }) => ({ ...r, portions: r.portions ?? [], yours: false }));
}

/** The meal builder's own search for one term (stored per term once complete, so the same term keeps giving the same list). */
async function findFood(admin: SupabaseClient, term: string): Promise<Food | null> {
  try {
    const { remoteMealFoods } = await import("./meal-food-search.server");
    const search = () => remoteMealFoods(admin, term, false, new AbortController().signal, undefined, LOOKUP_TIMEOUT_MS);
    let found = await search();
    // A half-answered search is not stored and could rank differently next time, so it gets one more try.
    if (found.incomplete && !found.limited) found = await search();
    return pickLookupFood(term, found.foods) ?? pickLookupFood(term, await savedFoods(admin, term));
  } catch (e) {
    console.warn("[instagram-import] food lookup failed", e instanceof Error ? e.message : "");
    return null;
  }
}

const ESTIMATE: Ask = {
  name: "food_estimates",
  system: `You estimate nutrition for foods a nutrition database could not match. For each numbered food return its index, grams (the weight of the whole amount) and calories, protein, carbs and fat in grams for the whole amount. Use null only when you truly cannot estimate. Return JSON only.`,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["foods"],
    properties: {
      foods: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["index", "grams", "calories", "protein", "carbs", "fat"],
          properties: { index: { type: "integer" }, grams: nullableNumber, calories: nullableNumber, protein: nullableNumber, carbs: nullableNumber, fat: nullableNumber },
        },
      },
    },
  },
};

/** The fallback for foods the database could not match: one extra model call for just those foods, marked as estimates. */
async function estimateFoods(foods: ImportFood[]): Promise<ImportFood[]> {
  if (!foods.length) return foods;
  try {
    const raw = await askModel([{ type: "text", text: foods.map((f, i) => `${i}. ${f.amount} ${f.unit} ${f.name}${f.grams ? ` (${f.grams} g)` : ""}`).join("\n") }], ESTIMATE);
    const rows = (raw && typeof raw === "object" && Array.isArray((raw as { foods?: unknown }).foods) ? (raw as { foods: unknown[] }).foods : []) as Record<string, unknown>[];
    const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100000 ? Math.round(v * 10) / 10 : null);
    return foods.map((f, i) => {
      const e = rows.find((r) => r?.["index"] === i);
      const nutrition = { calories: number(e?.["calories"]), protein: number(e?.["protein"]), carbs: number(e?.["carbs"]), fat: number(e?.["fat"]) };
      if (!e || Object.values(nutrition).every((v) => v === null)) return f;
      return { ...f, grams: f.grams ?? (number(e["grams"]) || null), nutrition, estimated: true };
    });
  } catch (e) {
    if (terminal(e)) throw e;
    console.warn("[instagram-import] estimate for unmatched foods failed", e instanceof GatewayError ? e.code : "");
    return foods;
  }
}

/** Gives every food its calories and macros: from the food database by weight where it matches, otherwise a marked estimate. Whatever numbers the model volunteered are dropped first. */
async function lookupNutrition(admin: SupabaseClient, result: ImportResult): Promise<ImportResult> {
  if (result.kind !== "meal") return result;
  if (!isMealIdeas(result)) return { ...result, foods: await nutritionFor(admin, result.foods) };
  // Every idea's foods go through the same lookup together; the amount marks stay, and a number the database could not give is marked apart.
  const done = await nutritionFor(admin, result.mealIdeas.flatMap((i) => i.foods).map(({ estimated: _amount, estimatedNumbers: _numbers, ...f }): ImportFood => f));
  let at = 0;
  const mealIdeas = result.mealIdeas.map((i) => ({
    ...i,
    foods: i.foods.map((f): ImportIdeaFood => {
      const d = done[at++];
      if (!d) return f;
      const { estimated: guessed, ...rest } = d;
      return { ...rest, estimated: f.estimated, ...(guessed ? { estimatedNumbers: true as const } : {}) };
    }),
  }));
  return { ...result, mealIdeas };
}

async function nutritionFor(admin: SupabaseClient, list: ImportFood[]): Promise<ImportFood[]> {
  const result = { foods: list };
  const blank = { calories: null, protein: null, carbs: null, fat: null };
  const matches = new Map<string, Food | null>();
  const find = async (terms: string[]) => {
    const fresh = [...new Set(terms)].filter((t) => t && !matches.has(t));
    for (let i = 0; i < fresh.length; i += LOOKUPS_AT_ONCE) {
      await Promise.all(fresh.slice(i, i + LOOKUPS_AT_ONCE).map(async (term) => matches.set(term, await findFood(admin, term))));
    }
  };
  // The database-style name first; the reel's own name is the second try.
  const first = (f: ImportFood) => (f.lookup || f.name).toLowerCase();
  const second = (f: ImportFood) => f.name.toLowerCase();
  await find(result.foods.map(first));
  await find(result.foods.filter((f) => !matches.get(first(f))).map(second));
  const looked = result.foods.map((f) => {
    const bare: ImportFood = { ...f, nutrition: blank };
    const match = matches.get(first(f)) ?? matches.get(second(f));
    return (match && withLookupNutrition(bare, match)) || null;
  });
  const missing = result.foods.filter((_, i) => !looked[i]).map((f): ImportFood => ({ ...f, nutrition: blank }));
  const estimated = await estimateFoods(missing);
  let next = 0;
  const foods = looked.map((f) => f ?? estimated[next++]).filter((f): f is ImportFood => !!f);
  console.log(`[instagram-import] nutrition: ${looked.filter(Boolean).length} of ${foods.length} foods from the food database, ${foods.filter((f) => f.estimated).length} estimated`);
  return foods;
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

/** Fetch (or reuse) the reel, read it, match it, cache it. Refreshing an older result never counts toward the hourly limit. */
export async function importReel(url: string, caller: ImportCaller): Promise<ImportView> {
  const link = parseInstagramUrl(url);
  if (!link) throw new ImportError("invalid_link");
  const admin = await adminClient();
  const cached = await loadRow(admin, link.shortcode);
  if (cached && isCurrentImportResult(cached.result)) return view(cached, cached.result);
  // Nothing can be fetched without the key, so that never uses up someone's hour.
  if (!cached?.scrape && !process.env["APIFY_API_TOKEN"]) throw new ImportError("not_configured");
  if (countsTowardLimit(cached)) await claimImport(admin, caller);
  const row = await ensureScraped(admin, link, cached);
  const { raw, read } = await analyzeReel(row, publicThumbUrl(row.thumbnail_url));
  const result: ImportResult = { ...(await lookupNutrition(admin, await matchLibrary(admin, shapeImportResult(raw)))), version: IMPORT_RESULT_VERSION, read };
  if (cached?.result) {
    // Even a version-current fill can have been built on the outdated base.
    // Remove all of that base's fills before publishing its replacement.
    const { error } = await admin.from("instagram_import_fills").delete().eq("shortcode", link.shortcode);
    if (error) throw new ImportError("failed", error.message);
  }
  const { error } = await admin.from("instagram_imports").update({ result, updated_at: new Date().toISOString() }).eq("shortcode", link.shortcode);
  if (error) throw new ImportError("failed", error.message);
  return view(row, result);
}

/** Every result consumer (open, fill and save) must use a current base. */
async function currentBase(admin: SupabaseClient, shortcode: string, userId: string | null): Promise<Row | null> {
  const row = await loadRow(admin, shortcode);
  if (!row?.result || isCurrentImportResult(row.result)) return row;
  await importReel(row.source_url, { userId, ipHash: null });
  return loadRow(admin, shortcode);
}

/** A finished import by shortcode; a member's screenshot-completed version wins for that member. */
export async function loadImport(shortcode: string, userId: string | null): Promise<ImportView | null> {
  if (!isShortcode(shortcode)) return null;
  const admin = await adminClient();
  const row = await currentBase(admin, shortcode, userId);
  if (!row?.result) return null;
  if (userId) {
    const { data } = await admin.from("instagram_import_fills").select("result").eq("shortcode", shortcode).eq("user_id", userId).maybeSingle();
    if (data && isCurrentImportResult(data.result as ImportResult | undefined)) return view(row, data.result as ImportResult);
    if (data?.result) {
      const { error } = await admin.from("instagram_import_fills").delete().eq("shortcode", shortcode).eq("user_id", userId);
      if (error) throw new ImportError("failed", error.message);
    }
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
  const row = await currentBase(admin, shortcode, userId);
  if (!row?.result || row.result.kind === "unclear") throw new ImportError("not_found");
  const partial = row.result;
  const raw = await askModel([
    {
      type: "text",
      text: `This reel was already read once, but part of it was missing (${partial.missing || "some of it was only on screen"}). Here is what was found so far as JSON:\n${JSON.stringify({ kind: partial.kind, title: partial.title, muscles: partial.muscles, days: (partial.days ?? []).map((d) => ({ number: d.dayNumber, focus: d.focus })), exercises: (partial.days ? partial.days.flatMap((d) => d.exercises.map((e) => ({ ...e, day: d.dayNumber }))) : partial.exercises.map((e) => ({ ...e, day: 1 }))).map(({ day, name, equipment, sets, reps, notes }) => ({ day, name, equipment: equipment ?? "", sets, reps, notes: notes ?? "" })), foods: partial.foods.map((f) => ({ name: f.name, lookup: f.lookup ?? "", amount: f.amount, unit: f.unit, grams: f.grams, section: f.section ?? "" })), mealIdeas: (partial.mealIdeas ?? []).map((i) => ({ title: i.title, emoji: i.emoji, foods: i.foods.map((f) => ({ name: f.name, lookup: f.lookup ?? "", amount: f.amount, unit: f.unit, grams: f.grams, estimated: f.estimated })) })) })}\n\nThe attached screenshots show the missing part. Return the full, merged result: keep what was found, add what the screenshots show, keep the same kind, title and days, keep meal ideas as meal ideas, and set complete to true unless something is still clearly missing.`,
    },
    ...images.slice(0, 3).map((url): Part => ({ type: "image_url", image_url: { url } })),
  ]);
  const shaped = shapeImportResult(raw);
  // Screenshots can only complete the same kind of import, never swap it.
  if (shaped.kind !== partial.kind) throw new ImportError("unreadable");
  const result: ImportResult = { ...(await lookupNutrition(admin, await matchLibrary(admin, retitleDays(shaped, partial.title)))), version: IMPORT_RESULT_VERSION, ...(partial.read ? { read: partial.read } : {}) };
  const { error } = await admin.from("instagram_import_fills").upsert({ shortcode, user_id: userId, result }, { onConflict: "shortcode,user_id" });
  if (error) throw new ImportError("failed", error.message);
  return view(row, result);
}

/* ── Saving ────────────────────────────────────────────────────────── */

type Ctx = { supabase: SupabaseClient; userId: string };
/** `ids` are the workouts or meals this call created (what Undo removes); when everything was saved before, the copies already there. */
export type SaveImportResult = { status: "saved" | "exists"; kind: "workout" | "meal"; id: string; ids: string[] } | { status: "missing" | "unclear" };

const MUSCLE_KEY: Record<string, string> = { back: "back", chest: "chest", legs: "quads", quads: "quads", glutes: "glutes", shoulders: "shoulders", arms: "biceps", biceps: "biceps", triceps: "triceps", core: "abs", abs: "abs", hamstrings: "hamstrings", calves: "calves" };

/** One workout per day of the reel, in day order (a one-day reel is one workout with no day number). Days saved before are left alone. */
async function saveWorkout(ctx: Ctx, v: ImportView): Promise<SaveImportResult> {
  const { supabase, userId } = ctx;
  const plan = workoutsToSave(v.result);
  const savedBefore = async () => {
    const { data } = await supabase.from("workouts").select("id, source_day").eq("user_id", userId).eq("source_url", v.sourceUrl);
    return new Map((data ?? []).map((w) => [(w.source_day as number | null) ?? null, w.id as string]));
  };
  const have = await savedBefore();
  const todo = plan.filter((w) => !have.has(w.day));
  const already = plan.flatMap((w) => have.get(w.day) ?? []);
  const exists = (ids: string[]): SaveImportResult => ({ status: "exists", kind: "workout", id: ids[0] ?? "", ids });
  if (plan.length && !todo.length) return exists(already);
  // Exercises the library doesn't have become the member's own exercises (initials tile), once per name.
  const unmatched = [...new Set(todo.flatMap((w) => w.exercises).filter((e) => !e.exerciseId).map((e) => e.name))];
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
  const created: string[] = [];
  for (const w of todo) {
    const exercises = w.exercises.flatMap((e) => {
      const exerciseId = e.exerciseId ?? own.get(e.name.toLowerCase());
      return exerciseId ? [{ exerciseId, sets: e.sets, ...(e.reps ? { reps: e.reps } : {}), ...(e.notes ? { tip: e.notes } : {}) }] : [];
    });
    if (!exercises.length) continue;
    const base = { user_id: userId, exercises, source_name: creatorCredit(v.creator), source_url: v.sourceUrl, source_day: w.day };
    let saved = await supabase.from("workouts").insert({ ...base, name: w.name }).select("id").maybeSingle();
    // Saved at the same moment from somewhere else: that copy stands.
    if (saved.error?.code === "23505") continue;
    // A title the word filter refuses must not block the save.
    if (saved.error) saved = await supabase.from("workouts").insert({ ...base, name: w.day ? dayTitle("Imported workout", w.day) : "Imported workout" }).select("id").maybeSingle();
    if (saved.error?.code === "23505") continue;
    if (saved.error || !saved.data) {
      // All days or none: a half-saved routine would be confusing and Undo could not reach it.
      if (created.length) await supabase.from("workouts").delete().in("id", created).eq("user_id", userId);
      throw new Error(saved.error?.message ?? "Could not save");
    }
    created.push(saved.data.id as string);
  }
  if (created.length) return { status: "saved", kind: "workout", id: created[0] ?? "", ids: created };
  const now = [...(await savedBefore()).values()];
  return now.length ? exists(now) : { status: "unclear" };
}

/** One normal meal per meal idea, in the reel's order (a one-meal reel is one meal with no idea number). Meals saved before are left alone. */
async function saveMeal(ctx: Ctx, v: ImportView): Promise<SaveImportResult> {
  const { mealAccess } = await import("./meals.server");
  const { admin, under18 } = await mealAccess(ctx);
  const plan = mealsToSave(v.result);
  const savedBefore = async () => {
    const { data } = await admin.from("meals").select("id, source_idea").eq("user_id", ctx.userId).eq("source_url", v.sourceUrl);
    return new Map((data ?? []).map((m) => [(m.source_idea as number | null) ?? null, m.id as string]));
  };
  const have = await savedBefore();
  const todo = plan.filter((m) => !have.has(m.idea));
  const exists = (ids: string[]): SaveImportResult => ({ status: "exists", kind: "meal", id: ids[0] ?? "", ids });
  if (plan.length && !todo.length) return exists(plan.flatMap((m) => have.get(m.idea) ?? []));
  const created: string[] = [];
  const madeFoods: string[] = [];
  const dropFoods = (ids: string[]) => (ids.length ? admin.from("meal_foods").delete().in("id", ids).eq("owner_id", ctx.userId) : null);
  // All meals or none: a half-saved set would be confusing and Undo could not reach it.
  const takeBack = async () => {
    if (created.length) await admin.from("meals").delete().in("id", created).eq("user_id", ctx.userId);
    await dropFoods(madeFoods);
  };
  for (const m of todo) {
    if (!m.foods.length) continue;
    const built = m.foods.map((f) => importedMealFood(f, { key: crypto.randomUUID(), foodId: `own:${crypto.randomUUID()}` }, under18));
    const foods: MealFood[] = built.map((b) => b.food);
    const foodIds = foods.map((f) => f.foodId);
    const { error: foodError } = await admin.from("meal_foods").insert(built.map((b) => ({ id: b.food.foodId, owner_id: ctx.userId, name: b.food.name, portions: JSON.parse(JSON.stringify(b.food.portions)), nutrition: JSON.parse(JSON.stringify(b.per100)) })));
    if (foodError) {
      await takeBack();
      throw new Error("Could not save foods");
    }
    const insert = (title: string) =>
      admin.from("meals").insert({ user_id: ctx.userId, name: title, snapshot: JSON.parse(JSON.stringify(buildSnapshot(title, null, foods, null))), source_name: creatorCredit(v.creator), source_url: v.sourceUrl, source_idea: m.idea }).select("id").maybeSingle();
    let saved = await insert(m.name || "Imported meal");
    // A title the word filter refuses must not block the save.
    if (saved.error && saved.error.code !== "23505") saved = await insert(m.idea ? `Imported meal ${m.idea}` : "Imported meal");
    if (saved.error?.code === "23505") {
      // Saved at the same moment from somewhere else: that copy stands.
      await dropFoods(foodIds);
      continue;
    }
    if (saved.error || !saved.data) {
      await dropFoods(foodIds);
      await takeBack();
      throw new Error("Couldn't save the meal. Try again.");
    }
    created.push(saved.data.id as string);
    madeFoods.push(...foodIds);
  }
  if (created.length) return { status: "saved", kind: "meal", id: created[0] ?? "", ids: created };
  const now = [...(await savedBefore()).values()];
  return now.length ? exists(now) : { status: "unclear" };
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
