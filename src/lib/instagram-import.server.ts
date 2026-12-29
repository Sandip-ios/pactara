import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanCircuits } from "./workout-circuit";
import { GatewayError, streamChatCompletion } from "@lovable.dev/ai-gateway";
import { getRequest } from "@tanstack/react-start/server";
import { foodRelevance, foodWords } from "./food-search";
import { buildSnapshot, canSeeNutrition, type Food, type MealFood } from "./meals";
import {
  FOOD_UNITS,
  IMPORT_RESULT_VERSION,
  VIDEO_RETRY_MS,
  isCurrentImportResult,
  isTrustedImportResult,
  isUnwatched,
  groundTextRead,
  storedResultPlan,
  importForViewer,
  creatorCredit,
  importedWorkoutItem,
  importedMealFood,
  isShortcode,
  matchExercise,
  dayTitle,
  importCircuits,
  mapImportExercises,
  withRounds,
  retitleDays,
  workoutsToSave,
  mealsToSave,
  isMealIdeas,
  parseInstagramUrl,
  pickLookupFood,
  shapeImportResult,
  withLookupNutrition,
  lookupNeeds,
  lookupQueries,
  farFromCreator,
  largestContributors,
  importServings,
  importTotals,
  isFullDay,
  scaleImportResult,
  type LookupNeeds,
  type ImportFood,
  type ImportIdeaFood,
  type ImportResult,
  type ImportView,
} from "./instagram-import";
import { importPreviewLine, type ImportPreview } from "./meal-share";
import { timeDoseSeconds } from "./workout-dose";
import { withStreamedVideo } from "./gateway-video-body.server";
import { IMPORT_LIMIT_PER_HOUR, clientIp, countsTowardLimit, importBucket, scrapeInProgress, type ImportCaller } from "./import-rate-limit";

/**
 * Server half of "Import from Instagram", in two steps. Opening: the reel is
 * fetched once through Apify and its cover copied to storage, saved by
 * shortcode in `instagram_imports` (service role only) with no result yet.
 * Reading: the AI model names what is in it, the food database gives the
 * calories and macros, and the result is cached on the same row. A row with
 * a scrape and no result is a reel that was opened but not read: it is read
 * from the stored scrape and never fetched or counted again. Older results
 * are re-read using the stored scrape when present. New reels are limited per
 * hour per member (or per hashed IP when signed out), counted once when the
 * reel is fetched; cache refreshes and previews never count.
 *
 * The video is streamed to the model while it downloads. When it cannot be
 * watched, the reel is read from its caption, transcript and cover only, and
 * that read may keep nothing the reel's own words do not name
 * (`groundTextRead`). Such a result is not final: the video is tried again at
 * most once an hour per reel, never counted toward anyone's limit.
 */

export type ImportErrorCode = "invalid_link" | "not_configured" | "not_found" | "unreadable" | "limited" | "failed";
export class ImportError extends Error {
  constructor(public code: ImportErrorCode, message?: string) {
    super(message ?? code);
  }
}

const BUCKET = "instagram-imports";
const TABLE = "instagram_imports";
const MODEL = "google/gemini-3.8-flash";
const ACTOR = "apify~instagram-reel-scraper";
/** Measured faster than the 256 MB default, and the same price: platform usage is not billed to us. */
const ACTOR_MEMORY_MB = 4096;

// Missing transcriptFetched means a legacy scrape, which already requested it.
// `videoAlternates`: other encodings of the same video when the scraper lists any. `fetchedAt`: when the reel was last fetched (missing on older scrapes).
type Scrape = { caption: string; transcript: string; videoUrl: string | null; videoAlternates?: string[]; seconds: number | null; transcriptFetched?: boolean; transcriptPending?: boolean; fetchedAt?: string };
type Row = { shortcode: string; source_url: string; creator_username: string | null; thumbnail_url: string | null; scrape: Scrape | null; result: ImportResult | null; updated_at?: string | null };
type Link = { shortcode: string; url: string };
/** What the import sheet shows before importing: thumbnail, caption and creator. */
export type ReelPreview = Omit<ImportView, "result">;

async function adminClient(): Promise<SupabaseClient> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function loadRow(admin: SupabaseClient, shortcode: string): Promise<Row | null> {
  const { data, error } = await admin.from(TABLE).select("shortcode, source_url, creator_username, thumbnail_url, scrape, result, updated_at").eq("shortcode", shortcode).maybeSingle();
  if (error) throw new ImportError("failed", error.message);
  return (data as Row | null) ?? null;
}

const preview = (row: Row): ReelPreview => ({ shortcode: row.shortcode, sourceUrl: row.source_url, creator: row.creator_username, thumbnailUrl: row.thumbnail_url, caption: row.scrape?.caption ?? "" });
const view = (row: Row, result: ImportResult): ImportView => ({ ...preview(row), result });

/* ── Apify ─────────────────────────────────────────────────────────── */

/**
 * Other encodings of the same video, largest first, when the scraper's item
 * lists any: one of them can fit when the main one is too big. (The reel
 * scraper gives a single video link today, so this is usually empty.)
 */
function otherVideoLinks(item: Record<string, unknown>, main: string | null): string[] {
  const found: { url: string; width: number }[] = [];
  for (const key of ["videoVersions", "video_versions", "videoUrls"]) {
    for (const v of Array.isArray(item[key]) ? (item[key] as unknown[]) : []) {
      const entry = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
      const link = str(typeof v === "string" ? v : entry["url"], 2000);
      if (/^https:\/\//.test(link) && link !== main && !found.some((f) => f.url === link)) found.push({ url: link, width: Number(entry["width"]) || 0 });
    }
  }
  return found.sort((a, b) => b.width - a.width).slice(0, 4).map((f) => f.url);
}

async function scrapeReel(url: string, includeTranscript = false): Promise<{ scrape: Scrape; creator: string | null; image: string | null }> {
  const token = process.env["APIFY_API_TOKEN"];
  if (!token) throw new ImportError("not_configured");
  const res = await fetch(`https://api.apify.com/v2/acts/${ACTOR}/run-sync-get-dataset-items?memory=${ACTOR_MEMORY_MB}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ username: [url], resultsLimit: 1, includeTranscript }),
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
  const videoUrl = str(item["videoUrl"], 2000) || null;
  const videoAlternates = otherVideoLinks(item, videoUrl);
  return {
    scrape: {
      caption: str(item["caption"], 4000),
      transcript: includeTranscript ? str(item["transcript"], 12000) : "",
      transcriptFetched: includeTranscript,
      videoUrl,
      ...(videoAlternates.length ? { videoAlternates } : {}),
      fetchedAt: new Date().toISOString(),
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
  required: ["kind", "title", "complete", "missing", "muscles", "days", "exercises", "foods", "sectionKind", "servings", "servingsSource", "creatorPerServing", "mealIdeas"],
  properties: {
    sectionKind: { type: "string", enum: ["day", "recipe", ""] },
    servings: { type: "integer" },
    servingsSource: { type: "string", enum: ["stated", "estimated", ""] },
    creatorPerServing: { type: "object", additionalProperties: false, required: ["calories", "protein"], properties: { calories: nullableNumber, protein: nullableNumber } },
    kind: { type: "string", enum: ["workout", "meal", "unclear"] },
    title: { type: "string" },
    complete: { type: "boolean" },
    missing: { type: "string" },
    muscles: { type: "array", items: { type: "string" } },
    days: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["number", "focus"], properties: { number: { type: "integer" }, focus: { type: "string" } } },
    },
    circuits: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["number", "evidence", "rounds", "restBetween", "restAfterRound"],
        properties: { number: { type: "integer" }, evidence: { type: "string" }, rounds: nullableNumber, restBetween: nullableNumber, restAfterRound: nullableNumber },
      },
    },
    exercises: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["day", "movement", "name", "equipment", "sets", "reps", "restSeconds", "circuit", "notes"],
        properties: {
          day: { type: "integer" },
          // Written before the name on purpose: the name has to follow from the whole repetition. Not kept in the result.
          movement: { type: "string" },
          name: { type: "string" },
          equipment: { type: "string", enum: ["barbell", "dumbbell", "kettlebell", "cable", "machine", "smith machine", "band", "bodyweight", ""] },
          sets: { type: "integer" },
          reps: { type: "string" },
          restSeconds: nullableNumber,
          // The number of the circuit it belongs to, 0 for none.
          circuit: { type: "integer" },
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

const WATCHED = `You turn one Instagram reel into either a workout or a meal for a fitness app. Use everything you are given: the caption, the spoken transcript, and the video (including text shown on screen). Return JSON only.`;

/** The read without the video. What it returns is checked in code afterwards (`groundTextRead`): an item whose evidence is not in the reel's own words is dropped. */
const NOT_WATCHED = `You turn one Instagram reel into either a workout or a meal for a fitness app. The video could NOT be watched: you are given only the caption, the transcript and, when there is one, the cover image. Return JSON only.

Because the video was not watched:
- List only exercises or foods that are named in the caption, in the transcript or in text you can read on the cover. Never work out what the reel probably shows.
- A topic, a title ("Complete shoulder workout"), a hashtag ("#shoulderworkout"), a muscle name ("Shoulders") or a picture of someone training or eating is not a workout or a meal: it names no exercise and no food.
- Song lyrics and background music in the transcript are not speech: take nothing from them.
- Give every exercise and every food its evidence: the exact words that name it, copied letter for letter from the caption or the transcript, or the exact words you read on the cover, and its source ("caption", "transcript" or "cover"). Leave out any item you cannot give such words for. Name each item with the words the reel uses.
- When nothing is named, return kind "unclear" with every list empty.
- complete is true only when the caption or the transcript clearly gives the full list. Otherwise it is false, and missing says the rest is only shown in the video.`;

const RULES = `Rules:
- kind: "workout" when the reel shows exercises to do, "meal" when it shows food to eat (a recipe, one meal, a full day of eating, or a set of separate meal ideas), otherwise "unclear".
- title: short, 2 to 5 words, no emojis, no creator name. Examples: "Wide back builder", "Lean & muscle day".
- Workout: list every exercise in order with its common gym name (for example "Lat Pulldown", "Dumbbell Bench Press"), sets as a whole number, and reps as short text ("10-12", "10 each", "30 sec"). When sets or reps are not given, use 3 sets and "10-12". equipment is what the exercise is done with in the reel (barbell, dumbbell, kettlebell, cable, machine, smith machine, band or bodyweight), or "" when you cannot tell; put it in the name too when the reel says it. notes is one short cue from the reel or "". restSeconds is the rest after a set in seconds when the reel shows or says it, otherwise null. muscles: up to 3 main muscle groups, one word each (Back, Chest, Legs, Glutes, Shoulders, Arms, Core).
- Watching a workout: go through the video clip by clip. A cut to a new movement, position, grip, camera angle or piece of equipment is a sign of a new exercise: decide for each clip which movement it is before writing the list. The same movement from another angle, or repeated later, is one exercise. Do not count posing, flexing, talking, warm-up shots or a "Follow for more" ending. Do not add an exercise because the workout seems to need it.
- movement: before naming an exercise, follow one full repetition from start to finish and describe it in one plain sentence: where it starts, its lowest or furthest point, where it ends, and what the feet, the legs and the arms do. Say outright whether the person stands up fully, whether the feet leave the floor or move apart, how high each leg goes and where the hands go. Never describe or name a movement from one still position: compare every moment of the same clip. You see a video as roughly one picture per second, and a repetition is often faster than that, so the same position can come up many times in a row while the rest of the movement falls between the pictures. Look for the pictures that differ: one picture in which the person stands tall between low ones means they stand up each repetition, and a person showing or warming up the movement just before it starts often gives the missing part. When the pictures leave part of the movement unseen, name only what you did see and do not fill the gap with a familiar exercise. Without a video, movement is "".
- name must fit that whole description. When no common gym name fits every part of it, use a short plain description of the movement as the name ("Squat to Overhead Reach") instead of the nearest familiar name: a wrong name is worse than a plain one.
- Bodyweight movements that look alike are told apart by the feet, the lowest point and the end position. Plain version first: a variant's name (pulse, hold, jack, jump, twist) is only right when its own mark is plainly seen all through the clip; otherwise use the plain movement. Squat: stands up between repetitions, however fast or bouncy it is and even when most pictures show the low position; squat pulse: the head and hips stay low from the first repetition to the last, with not one picture of the person standing or nearly standing; squat hold: does not move; jump squat: the feet leave the floor. Jumping jack and squat jack: the feet jump out and in; when the feet stay in place while the arms go overhead it is a squat with a reach, not a jack. Torso twist: both feet stay down and only the trunk turns; when a leg is kicked or lifted in front toward a hand it is a standing kick or a standing toe touch ("Standing Alternating Toe Touch Kick"), not a twist. High knees: the knees drive up in front with a quick hop; marching: the same without a hop; butt kicks: the heels go up behind.
- Movements that look alike stay separate: front raise (arms lifted in front), lateral raise (arms out to the sides, up to shoulder height), full-range lateral raise or Y raise (arms out to the sides and all the way overhead), upright row (bar pulled up along the body), shoulder press, rear delt fly. Name the equipment that is really used: a cable fly is not a machine fly. A bent curl bar is an EZ-bar, not a barbell: say "EZ-Bar" in the name. Keep the position in the name when it is clear (seated, standing, kneeling).
- Timers and rounds on screen: a clock that counts down or up while the exercise is being done is its work time: write it in reps as seconds or minutes ("20 sec", "1 min"), never as a number of repetitions. The time between two exercises or sets (a second countdown, a "Rest" label, or the gap from the end of one work clock to the start of the next) is the rest: put it in restSeconds. Work out both from the clock's highest value and the video's own time, not from one frame. A label such as "Round 1", "Round 2", "Round 3" that moves on with a different exercise each time only numbers the exercises: each one has 1 set. Rounds are repeated only when the same exercises come back in every round. Give only sets, reps, time and rest that the reel shows or says; restSeconds is null when it shows none, and never guessed.
- Circuits: a circuit is two or more different exercises done back to back as a group (one round), possibly repeated for a number of rounds; two exercises make a superset. Report one only when the reel, its on-screen text, the voice or the caption clearly says or shows it: words such as "circuit", "superset", "back to back", "repeat 3x", "3 rounds", "3 rounds of", or one running work and rest timer that goes from one exercise straight to the next. Then give the group a number (1, 2, 3 in the reel's order), put that number in circuit on each of its exercises, list them next to each other in the order they are done, and add it to circuits with: evidence (the exact words that say so, copied letter for letter, or for a running timer one short sentence on what it shows), rounds (how many times the whole group is done), restBetween (seconds of rest between two exercises inside the group) and restAfterRound (seconds of rest after the whole group). sets is then the number of rounds. rounds is only a number the reel says or shows: when it says to repeat but gives no number, rounds is null. "Round 1", "Round 2", "Round 3" with a DIFFERENT exercise each time is one pass through them: one circuit of all those exercises with rounds 1. A clip that loops or starts over is not another round. "3 sets of each", "4x10" or a plain list of exercises with sets is a normal workout, not a circuit; so is an ordinary list where you cannot tell. When it is unclear, there is no circuit: circuit is 0 on every exercise and circuits is empty. Exercises before or after the group that are done as normal sets keep circuit 0.
- AMRAP, EMOM, ladders and other formats that are not a fixed number of rounds are not circuits: list the exercises normally with circuit 0 and 1 set each, and start the notes of the first exercise with the format and its length ("AMRAP, 12 min", "EMOM, 10 min").
- Days: when the reel splits the workout into separate days or sessions ("Day 1 / Day 2", "Session A / B", "Workout 1 / 2", "Monday / Thursday"), keep them apart: number them 1, 2, 3 in the reel's order, set day on each exercise to the day it belongs to, and list each one in days with its number and a short focus of 1 to 3 words for what that day trains ("Quads", "Hamstrings & Glutes"). The title is then the name of the whole routine, without a day. When the reel is one workout (supersets, circuits and rounds are still one workout, and their exercises share a day), day is 1 on every exercise and days is empty. For a meal days is empty.
- A meal reel is one of three shapes. (1) One meal or recipe: list it in foods, mealIdeas empty; section is "" on every food unless the recipe is made of separate parts (see Recipe parts). (2) A full day of eating ("what I eat in a day", "full day of eating", a day's meals that add up to one day's total): still ONE meal in foods, with section set on each food, mealIdeas empty. (3) Meal ideas: the reel presents two or more separate, independent meals to choose from or rotate through, not one day's intake ("my food rotation", "5 high protein dinners", "meals I eat on repeat", several different plates shown one after another): leave foods empty and list each meal in mealIdeas, in the reel's order. Use shape 3 only when the meals stand on their own; when in doubt between 2 and 3, a reel that walks through one day (breakfast, then lunch, then dinner) is shape 2.
- Meal ideas: for each meal give title (the dish in 2 to 5 plain words, for example "Steak & veggies", "Wild salmon tacos"), emoji (one food emoji that fits that meal) and its foods with name, lookup, amount, unit and grams as described for a meal below. When the reel states or shows an amount, use it and set estimated to false. When the reel shows the plate but not the portion, estimate a typical single-serving portion from what is visible, always give grams for it, and set estimated to true. The title of the result is then a name for the whole set ("Healthy food rotation").
- Meal: ONE meal made of foods. For each food give: name (plain, as the reel calls it); amount and unit exactly as the reel gives them (g, oz, ml, cup, tbsp, tsp, piece, slice, scoop or serving; write fractions as decimals, so half a cup is 0.5 cup); grams (the weight of that whole amount when the reel states it or it converts reliably, otherwise null); and lookup (the food as a nutrition database lists it: 1 to 4 plain lower-case words, no brand, no flavour, no amount, for example "chicken breast", "white rice", "egg white", "whey protein"). Keep in lookup only what changes the numbers: the fat level ("nonfat greek yogurt", "whole milk"); for ground meat the nearest of 70, 75, 80, 85, 90, 93, 95 or 97 percent lean ("ground beef 95% lean"); and "dry" for cereals and grains weighed uncooked ("cream of rice dry"). Use "whey protein" for any whey powder. Do not give calories or macros: they are looked up afterwards. When the reel shows a full day of eating, set section on each food to the part of the day it belongs to (Breakfast, Lunch, Snack, Dinner, or the reel's own labels such as "Meal 1"); otherwise section is "" (except for Recipe parts). sectionKind is "day" when the sections are parts of a day.
- Recipe parts: when ONE recipe is made of separate components that are prepared apart (for example the chicken, the potatoes and a creamy sauce of a meal prep), set section on each food to the component it belongs to, in 1 to 3 plain words ("Chicken", "Potatoes", "Creamy sauce"), and set sectionKind to "recipe". A recipe made in one go has section "" on every food and sectionKind "".
- State and modifier words: when the reel says a food is raw or uncooked, or weighs it before cooking, keep "raw" in its name and in lookup ("chicken breast raw", "potatoes raw"); when it says cooked or grilled, keep "cooked". Keep "sugar free", "light", "reduced fat", "fat free", "low fat", "zero sugar" and "unsweetened" in the name and in lookup whenever the reel says them ("barbecue sauce sugar free", "cream cheese light"). Never drop these words: they change the numbers.
- Servings (shape 1 only): servings is the number of servings the WHOLE recipe makes, and the amounts in foods stay the amounts for the whole batch, never divided. When the reel, the on-screen text or the caption says it ("makes 5 servings", "serves 4", "5 meal preps"), use that number and set servingsSource to "stated". When it is clearly a batch but no number is given, estimate it from the number of containers or plates shown and set servingsSource to "estimated". For a single plated meal, a full day of eating and meal ideas, servings is 1 and servingsSource is "".
- creatorPerServing (shape 1 only): the calories and the grams of protein per serving that the reel, the on-screen text or the caption states ("580 CALS | 55G PROTEIN"). Give only what is stated and null for the rest; never work them out yourself.
- Never invent foods or exercises that are not in the reel.
- complete: false when part of the workout or day is clearly referenced but you could not read it (for example "full plan in the video" with nothing legible). missing: one short plain sentence saying what is missing, or "".
- For a meal leave muscles, exercises and circuits empty; for a workout leave foods and mealIdeas empty.`;

type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } } | { type: "video_url"; video_url: { url: string } };

type Ask = { system: string; name: string; schema: Record<string, unknown> };
export const READ_REEL: Ask = { system: `${WATCHED}\n\n${RULES}`, name: "reel_import", schema: RESULT_SCHEMA };

type ItemSchema = { required: readonly string[]; properties: Record<string, unknown> };
const withEvidence = <T extends ItemSchema>(item: T) => ({
  ...item,
  required: [...item.required, "evidence", "source"],
  properties: { ...item.properties, evidence: { type: "string" }, source: { type: "string", enum: ["caption", "transcript", "cover"] } },
});
const IDEA = RESULT_SCHEMA.properties.mealIdeas.items;
/** The same answer, with the words each exercise and food was taken from. */
export const READ_TEXT: Ask = {
  system: `${NOT_WATCHED}\n\n${RULES}`,
  name: "reel_import_from_text",
  schema: {
    ...RESULT_SCHEMA,
    properties: {
      ...RESULT_SCHEMA.properties,
      exercises: { type: "array", items: withEvidence(RESULT_SCHEMA.properties.exercises.items) },
      foods: { type: "array", items: withEvidence(RESULT_SCHEMA.properties.foods.items) },
      mealIdeas: { type: "array", items: { ...IDEA, properties: { ...IDEA.properties, foods: { type: "array", items: withEvidence(IDEA.properties.foods.items) } } } },
    },
  },
};

/** One streamed model call at temperature 0, so the same reel reads the same way; the answer is the concatenated JSON text. */
export async function askModel(parts: Part[], ask: Ask = READ_REEL): Promise<unknown> {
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

/**
 * The largest video that is watched. Measured against the gateway with this
 * model: a 74.8 MB video (99.7 MB once base64 inside the request) is accepted
 * and read, an 81.7 MB one (108.9 MB) is refused with 413, so requests end at
 * about 100 MB. 60 MB of video is an 80 MB request, a fifth under that.
 * Memory does not set the limit: the video is streamed, and on the runtime
 * the published app uses, sending a 46.9 MB video left memory unchanged.
 */
export const MAX_INLINE_VIDEO = 60_000_000;
/** Covers the whole download, which lasts as long as the upload it feeds: 60 MB needs 8 Mbit/s. */
const VIDEO_TIMEOUT_MS = 60_000;
/** A second try at the video starts only this early in the import, so the import stays inside its request. */
const VIDEO_SECOND_TRY_BEFORE_MS = 45_000;
const mb = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

type OpenedVideo = { body: ReadableStream<Uint8Array>; mime: string } | { skipped: string; expired?: true; tooBig?: true };

/** Starts the download and checks it before anything is sent on. The link is never logged (it is signed). */
async function openVideo(url: string): Promise<OpenedVideo> {
  if (!/^https:\/\//.test(url)) return { skipped: "no video link" };
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(VIDEO_TIMEOUT_MS) });
    // Instagram's video links expire: a refused download is the sign to fetch the reel once more.
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      return { skipped: `download status ${res.status}`, expired: true };
    }
    if (!res.body) return { skipped: `download status ${res.status}` };
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > MAX_INLINE_VIDEO) {
      await res.body.cancel().catch(() => undefined);
      return { skipped: `too big (${mb(declared)})`, tooBig: true };
    }
    const type = (res.headers.get("content-type") ?? "").split(";")[0]?.trim();
    return { body: res.body, mime: type?.startsWith("video/") ? type : "video/mp4" };
  } catch (e) {
    return { skipped: e instanceof Error && e.name === "TimeoutError" ? "download timed out" : "download failed" };
  }
}

type Tally = { bytes: number; tooBig: boolean; failed: string };
/** Counts the bytes as they pass and stops a download that turns out bigger than it said. */
function counted(body: ReadableStream<Uint8Array>, tally: Tally): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) return controller.close();
      tally.bytes += value.byteLength;
      if (tally.bytes > MAX_INLINE_VIDEO) {
        tally.tooBig = true;
        await reader.cancel().catch(() => undefined);
        return controller.error(new Error("video too big"));
      }
      controller.enqueue(value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}

/** Out of credits, rate limited or not allowed: another call would fail the same way. */
const terminal = (e: unknown) => e instanceof GatewayError && [401, 402, 403, 429].includes(e.httpStatus ?? 0);
/** The request itself is too large: sending it again cannot work. */
const tooLarge = (e: unknown) => e instanceof GatewayError && e.httpStatus === 413;

type Watched = { raw: unknown; bytes: number } | { skipped: string; expired?: true; tooBig?: true };

/**
 * Has the model watch one video link. The bytes go from the download to the
 * model as base64 while they arrive, so the video is never held whole. When
 * the model refuses it or the call fails for a reason that can pass, it is
 * tried once more with a fresh download.
 */
async function watchVideo(url: string, brief: Part, startedAt: number): Promise<Watched> {
  let opened: OpenedVideo | null = await openVideo(url);
  if ("skipped" in opened) return opened;
  const { mime } = opened;
  let why = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const tally: Tally = { bytes: 0, tooBig: false, failed: "" };
    let sent = false;
    const open = async () => {
      sent = true;
      const video: OpenedVideo = opened ?? (await openVideo(url));
      opened = null;
      if ("skipped" in video) {
        tally.failed = video.skipped;
        throw new Error(video.skipped);
      }
      return counted(video.body, tally);
    };
    try {
      const raw = await withStreamedVideo(mime, open, (dataUrl) => askModel([brief, { type: "video_url", video_url: { url: dataUrl } }]));
      // An answer that came back without the video having been sent is not a read of the video.
      if (sent && tally.bytes > 0) return { raw, bytes: tally.bytes };
      why = sent ? "empty download" : "video was not sent";
      break;
    } catch (e) {
      if (terminal(e)) throw e;
      why = tally.tooBig ? `too big (over ${mb(MAX_INLINE_VIDEO)})`
        : tally.failed ? tally.failed
        : `model refused the video (${e instanceof GatewayError ? `${e.code} ${e.httpStatus ?? ""}`.trim() : e instanceof Error ? e.message : "error"})`;
      if (tally.tooBig) return { skipped: why, tooBig: true };
      if (tooLarge(e) || Date.now() - startedAt > VIDEO_SECOND_TRY_BEFORE_MS) break;
      if (attempt === 1) console.log("[instagram-import] the video read failed, trying once more");
    }
  }
  const unused = opened as OpenedVideo | null;
  if (unused && "body" in unused) await unused.body.cancel().catch(() => undefined);
  return { skipped: why };
}

/** What the model is told next to the video or the cover. */
function reelBrief(row: Row, watching: boolean): Part {
  return {
    type: "text",
    text: [`Creator: @${row.creator_username ?? "unknown"}`, `Caption:\n${row.scrape?.caption || "(none)"}`,
      watching && row.scrape?.transcriptFetched === false
        ? "No transcript is given: listen to what is said in the video and read any text shown on screen."
        : `Transcript:\n${row.scrape?.transcript || "(none)"}`].join("\n\n"),
  };
}

/**
 * Tries to have the reel's video watched. A link that is too big gives way to
 * a smaller encoding when the scrape lists one. `refetch` is offered only for
 * a stored scrape: when its video link no longer downloads, the reel is
 * fetched once more.
 */
async function watchReel(stored: Row, startedAt: number, refetch?: () => Promise<Row | null>): Promise<{ raw: unknown; row: Row } | { why: string; row: Row }> {
  let row = stored;
  let why = "no video link";
  let refetched = false;
  for (;;) {
    let again = false;
    const links = [row.scrape?.videoUrl, ...(row.scrape?.videoAlternates ?? [])].filter((l): l is string => !!l);
    for (const link of links) {
      const watched = await watchVideo(link, reelBrief(row, true), startedAt);
      if ("raw" in watched) {
        console.log(`[instagram-import] ${row.shortcode} read from: video streamed to the model (${mb(watched.bytes)})`);
        return { raw: watched.raw, row };
      }
      why = watched.skipped;
      if (watched.tooBig) continue;
      if (watched.expired && refetch && !refetched) {
        refetched = true;
        const fresh = await refetch();
        if (fresh?.scrape) {
          again = !!fresh.scrape.videoUrl && fresh.scrape.videoUrl !== row.scrape?.videoUrl;
          row = fresh;
        }
      }
      break;
    }
    if (!again) return { why, row };
  }
}

/**
 * The read without the video: caption, transcript and cover, with the
 * separate instruction, and then only what the reel's own words name.
 */
async function readFromText(stored: Row, thumbnailPublicUrl: string | null, why: string, transcriptBackup?: (row: Row) => Promise<Row | null>): Promise<{ raw: unknown; row: Row }> {
  let row = stored;
  if (transcriptBackup && (row.scrape?.transcriptFetched === false || row.scrape?.transcriptPending)) {
    row = (await transcriptBackup(row)) ?? row;
  }
  const text = reelBrief(row, false);
  const answer = await askModel(thumbnailPublicUrl ? [text, { type: "image_url", image_url: { url: thumbnailPublicUrl } }] : [text], READ_TEXT);
  const checked = groundTextRead(answer, { caption: row.scrape?.caption ?? "", transcript: row.scrape?.transcript ?? "" });
  console.log(`[instagram-import] ${row.shortcode} read from: caption, transcript${thumbnailPublicUrl ? " and cover" : ""} (${why}); ${checked.kept} named in the reel's words, ${checked.dropped} left out`);
  return { raw: checked.raw, row };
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
async function findFood(admin: SupabaseClient, term: string, needs: LookupNeeds, strict = false): Promise<Food | null> {
  try {
    const { remoteMealFoods } = await import("./meal-food-search.server");
    // A food that must be raw, cooked or "sugar free" is never given the other version: no entry means no match, and the estimate takes over.
    for (const query of lookupQueries(term, needs)) {
      const search = () => remoteMealFoods(admin, query, false, new AbortController().signal, undefined, LOOKUP_TIMEOUT_MS);
      let found = await search();
      // A half-answered search is not stored and could rank differently next time, so it gets one more try.
      if (found.incomplete && !found.limited) found = await search();
      const hit = pickLookupFood(query, found.foods, needs, strict) ?? pickLookupFood(query, await savedFoods(admin, query), needs, strict);
      if (hit) return hit;
    }
    return null;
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
  if (!isMealIdeas(result)) return { ...result, foods: await recheckAgainstCreator(admin, result, await nutritionFor(admin, result.foods)) };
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

/** The words that decide the entry are read from the reel's name and the lookup term together. */
const needsOf = (f: ImportFood) => lookupNeeds(f.name, f.lookup);
// The database-style name first; the reel's own name is the second try.
const firstTerm = (f: ImportFood) => (f.lookup || f.name).toLowerCase();
const secondTerm = (f: ImportFood) => f.name.toLowerCase();

/**
 * When the creator states calories per serving and ours are more than a
 * quarter away, the three biggest foods are looked up once more, taking only
 * an entry that is plainly that food in the stated state. Our numbers stay
 * our own either way: the creator's are never copied in.
 */
async function recheckAgainstCreator(admin: SupabaseClient, result: ImportResult, foods: ImportFood[]): Promise<ImportFood[]> {
  const stated = result.creatorPerServing?.calories;
  const servings = importServings(result);
  if (isFullDay(result) || !farFromCreator(foods, servings, stated)) return foods;
  const out = [...foods];
  let changed = 0;
  for (const i of largestContributors(foods)) {
    const f = foods[i];
    if (!f) continue;
    const needs = needsOf(f);
    const match = (await findFood(admin, firstTerm(f), needs, true)) ?? (secondTerm(f) !== firstTerm(f) ? await findFood(admin, secondTerm(f), needs, true) : null);
    const again = match && withLookupNutrition({ ...f, nutrition: { calories: null, protein: null, carbs: null, fat: null } }, match);
    if (again && again.nutrition.calories !== f.nutrition.calories) {
      out[i] = again;
      changed++;
    }
  }
  const per = (list: ImportFood[]) => Math.round((importTotals(list).calories ?? 0) / servings);
  console.log(`[instagram-import] creator states ${stated} cal per serving, ours ${per(foods)}: rechecked the biggest foods, ${changed} changed, now ${per(out)}`);
  return out;
}

async function nutritionFor(admin: SupabaseClient, list: ImportFood[]): Promise<ImportFood[]> {
  const result = { foods: list };
  const blank = { calories: null, protein: null, carbs: null, fat: null };
  const matches = new Map<string, Food | null>();
  const keyOf = (term: string, needs: LookupNeeds) => `${term}|${needs.state ?? ""}|${needs.modifiers.join(",")}|${needs.fried ? "fried" : ""}|${needs.addedFat ? "fat" : ""}`;
  const find = async (asks: { term: string; needs: LookupNeeds }[]) => {
    const fresh = [...new Map(asks.filter((a) => a.term && !matches.has(keyOf(a.term, a.needs))).map((a) => [keyOf(a.term, a.needs), a])).values()];
    for (let i = 0; i < fresh.length; i += LOOKUPS_AT_ONCE) {
      await Promise.all(fresh.slice(i, i + LOOKUPS_AT_ONCE).map(async (a) => matches.set(keyOf(a.term, a.needs), await findFood(admin, a.term, a.needs))));
    }
  };
  const first = (f: ImportFood) => keyOf(firstTerm(f), needsOf(f));
  const second = (f: ImportFood) => keyOf(secondTerm(f), needsOf(f));
  await find(result.foods.map((f) => ({ term: firstTerm(f), needs: needsOf(f) })));
  await find(result.foods.filter((f) => !matches.get(first(f))).map((f) => ({ term: secondTerm(f), needs: needsOf(f) })));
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

const FETCH_WAIT_MS = 90_000;
const FETCH_POLL_MS = 3_000;
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * Marks the reel as being fetched by this request, so two requests for the
 * same reel never both pay for a scrape. A new reel is claimed by inserting
 * its row (the shortcode is the key, so only one insert wins); a row left
 * without a scrape is claimed by moving its `updated_at` from the value this
 * request read. False means another request holds it.
 */
async function claimFetch(admin: SupabaseClient, link: Link, cached: Row | null): Promise<boolean> {
  const now = new Date().toISOString();
  if (!cached) {
    const { error } = await admin.from(TABLE).insert({ shortcode: link.shortcode, source_url: link.url, updated_at: now });
    if (!error) return true;
    if (error.code === "23505") return false;
    throw new ImportError("failed", error.message);
  }
  if (scrapeInProgress(cached)) return false;
  let claim = admin.from(TABLE).update({ updated_at: now }).eq("shortcode", link.shortcode).is("scrape", null);
  if (cached.updated_at) claim = claim.eq("updated_at", cached.updated_at);
  const { data, error } = await claim.select("shortcode").maybeSingle();
  if (error) throw new ImportError("failed", error.message);
  return !!data;
}

/** A fetch that did not finish gives the reel back, so the next request can try at once. */
async function releaseFetch(admin: SupabaseClient, link: Link, cached: Row | null): Promise<void> {
  if (cached?.result) await admin.from(TABLE).update({ updated_at: cached.updated_at ?? new Date(0).toISOString() }).eq("shortcode", link.shortcode).is("scrape", null);
  else await admin.from(TABLE).delete().eq("shortcode", link.shortcode).is("scrape", null).is("result", null);
}

/** The Apify run itself: scrape, copy the cover (kept when there already is one) and store both on the reel's row. */
async function fetchAndStore(admin: SupabaseClient, link: Link, held: Row | null): Promise<Row> {
  const fetched = await scrapeReel(link.url);
  const { creator, image } = fetched;
  const scrape = held?.scrape && held.scrape.transcriptFetched !== false
    ? { ...fetched.scrape, transcript: held.scrape.transcript, transcriptFetched: true, ...(held.scrape.transcriptPending ? { transcriptPending: true } : {}) }
    : fetched.scrape;
  const thumbnail = held?.thumbnail_url ?? (await storeThumbnail(admin, link.shortcode, image));
  const values = { source_url: link.url, creator_username: creator, thumbnail_url: thumbnail, scrape, updated_at: new Date().toISOString() };
  const update = admin.from(TABLE).update(values).eq("shortcode", link.shortcode);
  if (held?.scrape?.transcriptFetched === false) {
    // A concurrent transcript claim must never be undone by a slower link refresh.
    const { data, error } = await update.eq("scrape->>transcriptFetched", "false").select("shortcode").maybeSingle();
    if (error) throw new ImportError("failed", error.message);
    if (!data) return (await loadRow(admin, link.shortcode)) ?? held;
  } else {
    const { error } = await update;
    if (error) throw new ImportError("failed", error.message);
  }
  return { shortcode: link.shortcode, ...values, result: held?.result ?? null };
}

/**
 * The reel's stored scrape, fetching it when there is none. One Apify run and
 * one count toward the hourly limit per reel: whoever claims the reel is
 * counted and fetches, anyone else arriving meanwhile waits for that scrape.
 */
async function ensureScraped(admin: SupabaseClient, link: Link, cached: Row | null, caller: ImportCaller): Promise<Row> {
  const started = Date.now();
  let row = cached;
  for (;;) {
    if (row?.scrape) return row;
    // Nothing can be fetched without the key, so that never uses up someone's hour.
    if (!process.env["APIFY_API_TOKEN"]) throw new ImportError("not_configured");
    if (await claimFetch(admin, link, row)) break;
    if (Date.now() - started > FETCH_WAIT_MS) throw new ImportError("failed", "Timed out waiting for the reel to be fetched");
    await sleep(FETCH_POLL_MS);
    row = await loadRow(admin, link.shortcode);
  }
  try {
    if (countsTowardLimit(row)) await claimImport(admin, caller);
    return await fetchAndStore(admin, link, row);
  } catch (e) {
    await releaseFetch(admin, link, row).catch(() => undefined);
    throw e;
  }
}

/** A stored video link stopped downloading: fetch the reel once more. Never counted, and only one request does it. */
async function refreshScrape(admin: SupabaseClient, link: Link, row: Row): Promise<Row | null> {
  if (row.scrape?.transcriptPending) return fetchTranscript(admin, link, row);
  if (!process.env["APIFY_API_TOKEN"]) return null;
  try {
    let claim = admin.from(TABLE).update({ updated_at: new Date().toISOString() }).eq("shortcode", link.shortcode);
    if (row.updated_at) claim = claim.eq("updated_at", row.updated_at);
    const { data } = await claim.select("shortcode").maybeSingle();
    if (!data) return await loadRow(admin, link.shortcode);
    return await fetchAndStore(admin, link, row);
  } catch (e) {
    console.warn("[instagram-import] fetching the reel again failed", e instanceof ImportError ? e.code : "");
    return null;
  }
}

/** Claim the one paid transcript attempt in the scrape JSON before calling Apify.
 * The fetched mark survives failure; pending lets concurrent readers wait for
 * the winner without sharing an in-flight promise between Worker requests. */
async function fetchTranscript(admin: SupabaseClient, link: Link, initial: Row): Promise<Row | null> {
  let row = initial;
  const started = Date.now();
  try {
    for (;;) {
      if (!row.scrape) return row;
      if (row.scrape.transcriptPending) {
        if (Date.now() - started > FETCH_WAIT_MS) return row;
        await sleep(FETCH_POLL_MS);
        row = (await loadRow(admin, link.shortcode)) ?? row;
        continue;
      }
      if (row.scrape.transcriptFetched !== false || !process.env["APIFY_API_TOKEN"]) return row;
      const scrape: Scrape = { ...row.scrape, transcriptFetched: true, transcriptPending: true };
      let claim = admin.from(TABLE).update({ scrape, updated_at: new Date().toISOString() })
        .eq("shortcode", link.shortcode).eq("scrape->>transcriptFetched", "false");
      claim = row.updated_at ? claim.eq("updated_at", row.updated_at) : claim.is("updated_at", null);
      const { data, error } = await claim.select("shortcode").maybeSingle();
      if (error) throw new ImportError("failed", error.message);
      if (!data) {
        row = (await loadRow(admin, link.shortcode)) ?? row;
        if (Date.now() - started > FETCH_WAIT_MS) return row;
        continue;
      }
      row = { ...row, scrape };
      try {
        const fetched = await scrapeReel(link.url, true);
        row = { ...row, scrape: { ...fetched.scrape, transcriptPending: false } };
      } catch (e) {
        row = { ...row, scrape: { ...scrape, transcriptPending: false } };
        console.warn("[instagram-import] transcript backup failed", e instanceof ImportError ? e.code : "");
      }
      const { error: saveError } = await admin.from(TABLE).update({ scrape: row.scrape, updated_at: new Date().toISOString() }).eq("shortcode", link.shortcode);
      if (saveError) throw new ImportError("failed", saveError.message);
      return row;
    }
  } catch (e) {
    console.warn("[instagram-import] transcript backup unavailable", e instanceof ImportError ? e.code : "");
    return row;
  }
}

/** The sheet's "Copied link" card: only a reel that was imported before. Never fetches the reel, so it costs nothing and never counts toward the limit. */
export async function previewReel(url: string): Promise<ReelPreview | null> {
  const link = parseInstagramUrl(url);
  if (!link) throw new ImportError("invalid_link");
  const row = await loadRow(await adminClient(), link.shortcode);
  // Opened but not read yet is not imported yet.
  return row?.result ? preview(row) : null;
}

export type OpenedReel = { shortcode: string; creator: string | null; thumbnailUrl: string | null };

/**
 * Step one of an import: the reel's cover and creator, as early as possible.
 * A reel with a stored cover answers at once; a new one is counted, fetched
 * and saved without a result, for `importReel` to read.
 */
export async function openReel(url: string, caller: ImportCaller): Promise<OpenedReel> {
  const link = parseInstagramUrl(url);
  if (!link) throw new ImportError("invalid_link");
  const admin = await adminClient();
  const cached = await loadRow(admin, link.shortcode);
  const row = cached && (cached.thumbnail_url || isCurrentImportResult(cached.result)) ? cached : await ensureScraped(admin, link, cached, caller);
  return { shortcode: row.shortcode, creator: row.creator_username, thumbnailUrl: row.thumbnail_url };
}

/** Marks this reel's video as being tried now, on the stored result, so only one request tries it. Null when another request got there first. */
async function claimVideoRetry(admin: SupabaseClient, row: Row & { result: ImportResult }, now: number): Promise<(Row & { result: ImportResult }) | null> {
  const at = new Date(now).toISOString();
  const result: ImportResult = { ...row.result, videoTriedAt: at };
  const claim = admin.from(TABLE).update({ result, updated_at: at }).eq("shortcode", row.shortcode);
  const { data, error } = await (row.updated_at ? claim.eq("updated_at", row.updated_at) : claim.is("updated_at", null)).select("shortcode").maybeSingle();
  if (error) throw new ImportError("failed", error.message);
  return data ? { ...row, result, updated_at: at } : null;
}

/** A retry may pay for a new fetch of the reel only when the last one is at least an hour old. */
const fetchedLongAgo = (scrape: Scrape | null, now: number) => {
  const at = Date.parse(scrape?.fetchedAt ?? "");
  return !Number.isFinite(at) || now - at >= VIDEO_RETRY_MS;
};

/**
 * Step two, and the whole import when called on its own: reuse the stored
 * scrape (or fetch the reel), read it, match it, cache it. Refreshing an
 * older result never counts toward the hourly limit, and neither does trying
 * the video again for a reel that was read without it (`retryVideo` is the
 * member's "Try again", which does not wait for the hour).
 */
export async function importReel(url: string, caller: ImportCaller, options: { retryVideo?: boolean } = {}): Promise<ImportView> {
  const startedAt = Date.now();
  const link = parseInstagramUrl(url);
  if (!link) throw new ImportError("invalid_link");
  const admin = await adminClient();
  let cached = await loadRow(admin, link.shortcode);
  let plan = storedResultPlan(cached?.result, startedAt, options.retryVideo === true);
  if (cached?.result && plan === "serve") return view(cached, cached.result);
  if (cached?.result && plan === "retry_video") {
    const claimed = await claimVideoRetry(admin, { ...cached, result: cached.result }, startedAt);
    if (claimed) cached = claimed;
    else {
      // Another request is trying this reel's video right now: no second try, and nothing unchecked is served.
      cached = await loadRow(admin, link.shortcode);
      if (cached && isTrustedImportResult(cached.result)) return view(cached, cached.result);
      plan = "reread_text";
    }
  }
  const earlier = cached?.result ?? null;
  const scraped = await ensureScraped(admin, link, cached, caller);
  // Only a scrape stored earlier can hold an expired video link.
  const mayRefetch = scraped === cached && (plan !== "retry_video" || fetchedLongAgo(scraped.scrape, startedAt));
  const watched = plan === "reread_text"
    ? { why: "video already tried this hour", row: scraped }
    : await watchReel(scraped, startedAt, mayRefetch ? () => refreshScrape(admin, link, scraped) : undefined);
  let row = watched.row;
  let result: ImportResult;
  if ("raw" in watched) {
    result = { ...(await lookupNutrition(admin, await matchLibrary(admin, shapeImportResult(watched.raw)))), version: IMPORT_RESULT_VERSION, read: "video" };
  } else {
    // Still not watched: an earlier result that was already checked stays as it is (and so do the screenshots members added to it).
    if (plan === "retry_video" && earlier && isTrustedImportResult(earlier)) return view(row, earlier);
    const text = await readFromText(row, publicThumbUrl(row.thumbnail_url), watched.why, (r) => fetchTranscript(admin, link, r));
    row = text.row;
    const videoTriedAt = plan === "reread_text" && earlier?.videoTriedAt ? earlier.videoTriedAt : new Date(startedAt).toISOString();
    result = { ...(await lookupNutrition(admin, await matchLibrary(admin, shapeImportResult(text.raw)))), version: IMPORT_RESULT_VERSION, read: "text", grounded: true, videoTriedAt };
  }
  if (earlier) {
    // Even a version-current fill can have been built on the outdated base.
    // Remove all of that base's fills before publishing its replacement.
    const { error } = await admin.from("instagram_import_fills").delete().eq("shortcode", link.shortcode);
    if (error) throw new ImportError("failed", error.message);
  }
  const { error } = await admin.from(TABLE).update({ result, updated_at: new Date().toISOString() }).eq("shortcode", link.shortcode);
  if (error) throw new ImportError("failed", error.message);
  return view(row, result);
}

/** Whether calorie and macro numbers must be kept from this member. Unknown counts as under 18, so a failed lookup never lets a number through. */
async function memberUnder18(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await admin.from("profiles").select("birthday").eq("id", userId).maybeSingle();
  if (error) return true;
  return !canSeeNutrition((data as { birthday?: string | null } | null)?.birthday ?? null);
}

/** `importInstagramReel`: the import as this caller may see it. A signed-in member under 18 gets no calorie or macro number; signed out is unchanged. */
export async function importReelForCaller(url: string, retryVideo = false): Promise<ImportView> {
  const caller = await importCaller();
  // "Try again" is the signed-in sheet's button: signed out, the video waits for its hourly try like any other import.
  const imported = await importReel(url, caller, { retryVideo: retryVideo && !!caller.userId });
  if (!caller.userId) return imported;
  return { ...imported, result: importForViewer(imported.result, await memberUnder18(await adminClient(), caller.userId)) };
}

/** Every result consumer (open, fill and save) must use a current base, and never an unchecked read without the video. */
async function currentBase(admin: SupabaseClient, shortcode: string, userId: string | null): Promise<Row | null> {
  const row = await loadRow(admin, shortcode);
  if (!row?.result || isTrustedImportResult(row.result)) return row;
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

/**
 * What a /i/ link shows before anyone opens it: the stored import everyone
 * shares, never a member's own screenshot version. Null when it has not been
 * read, holds nothing to show, or is waiting to be read again. Never fetches.
 */
export async function loadImportPreview(shortcode: string, under18 = false): Promise<{ preview: ImportPreview; result: ImportResult } | null> {
  if (!isShortcode(shortcode)) return null;
  const { data, error } = await (await adminClient()).from(TABLE).select("result").eq("shortcode", shortcode).maybeSingle();
  if (error) throw new ImportError("failed", error.message);
  const stored = (data?.result ?? null) as ImportResult | null;
  if (!isTrustedImportResult(stored) || stored.kind === "unclear") return null;
  const result = importForViewer(stored, under18);
  return { preview: { title: result.title, line: importPreviewLine(result) }, result };
}

const IMAGE_DATA_URL = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const MAX_SCREENSHOT_CHARS = 6_000_000;
export function validScreenshot(v: unknown): v is string {
  return typeof v === "string" && v.length <= MAX_SCREENSHOT_CHARS && IMAGE_DATA_URL.test(v);
}

/**
 * Screenshots fallback: the partial result plus up to 3 screenshots go back
 * to the model, and the completed version is kept for this member only. For
 * a reel that could not be watched and gave nothing real there is no partial
 * result and no known kind: the screenshots alone decide both.
 */
export async function fillFromScreenshots(userId: string, shortcode: string, images: string[]): Promise<ImportView> {
  const admin = await adminClient();
  const row = await currentBase(admin, shortcode, userId);
  if (!row?.result) throw new ImportError("not_found");
  const partial = row.result;
  const unwatched = isUnwatched(partial);
  // A reel that was watched and holds no workout or meal has nothing to complete.
  if (partial.kind === "unclear" && !unwatched) throw new ImportError("not_found");
  const raw = await askModel([
    {
      type: "text",
      text: unwatched ? `This reel's video could not be watched, and its caption and transcript name no exercise and no food.\n\nCaption:\n${row.scrape?.caption || "(none)"}\n\nThe attached screenshots were taken from the reel by the person importing it. Build the result only from what the screenshots show: the text on them and the exercises or foods you can clearly see. Decide the kind from them. When they show neither exercises nor food, return kind "unclear" with every list empty. Set complete to true unless something is clearly still missing.` : `This reel was already read once, but part of it was missing (${partial.missing || "some of it was only on screen"}). Here is what was found so far as JSON:\n${JSON.stringify({ kind: partial.kind, title: partial.title, muscles: partial.muscles, days: (partial.days ?? []).map((d) => ({ number: d.dayNumber, focus: d.focus })), circuits: importCircuits(partial), exercises: (partial.days ? partial.days.flatMap((d) => d.exercises.map((e) => ({ ...e, day: d.dayNumber }))) : partial.exercises.map((e) => ({ ...e, day: 1 }))).map(({ day, name, equipment, sets, reps, restSeconds, notes, circuit }) => ({ circuit: circuit ? Number(circuit.id.slice(1)) : 0, day, name, equipment: equipment ?? "", sets, reps, restSeconds: restSeconds ?? null, notes: notes ?? "" })), foods: partial.foods.map((f) => ({ name: f.name, lookup: f.lookup ?? "", amount: f.amount, unit: f.unit, grams: f.grams, section: f.section ?? "" })), sectionKind: partial.recipeParts ? "recipe" : isFullDay(partial) ? "day" : "", servings: importServings(partial), servingsSource: partial.servings ? partial.servingsSource ?? "estimated" : "", creatorPerServing: { calories: partial.creatorPerServing?.calories ?? null, protein: partial.creatorPerServing?.protein ?? null }, mealIdeas: (partial.mealIdeas ?? []).map((i) => ({ title: i.title, emoji: i.emoji, foods: i.foods.map((f) => ({ name: f.name, lookup: f.lookup ?? "", amount: f.amount, unit: f.unit, grams: f.grams, estimated: f.estimated })) })) })}\n\nThe attached screenshots show the missing part. Return the full, merged result: keep what was found, add what the screenshots show, keep the same kind, title, days and circuits, keep meal ideas as meal ideas, keep servings, servingsSource, creatorPerServing and sectionKind unless the screenshots state them, and set complete to true unless something is still clearly missing.`,
    },
    ...images.slice(0, 3).map((url): Part => ({ type: "image_url", image_url: { url } })),
  ]);
  const shaped = shapeImportResult(raw);
  // Screenshots can only complete the same kind of import, never swap it; with nothing found before, they must show a workout or a meal.
  if (unwatched ? shaped.kind === "unclear" : shaped.kind !== partial.kind) throw new ImportError("unreadable");
  const titled = !unwatched && partial.title ? retitleDays(shaped, partial.title) : shaped;
  const result: ImportResult = { ...(await lookupNutrition(admin, await matchLibrary(admin, titled))), version: IMPORT_RESULT_VERSION, ...(partial.read ? { read: partial.read } : {}), ...(partial.grounded ? { grounded: true as const } : {}) };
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
async function saveWorkout(ctx: Ctx, v: ImportView, rounds: Readonly<Record<string, number>>): Promise<SaveImportResult> {
  const { supabase, userId } = ctx;
  const plan = workoutsToSave(withRounds(v.result, rounds));
  const savedBefore = async () => {
    const { data } = await supabase.from("workouts").select("id, source_day").eq("user_id", userId).eq("source_url", v.sourceUrl);
    return new Map((data ?? []).map((w) => [(w.source_day as number | null) ?? null, w.id as string]));
  };
  const have = await savedBefore();
  const todo = plan.filter((w) => !have.has(w.day));
  const already = plan.flatMap((w) => have.get(w.day) ?? []);
  const exists = (ids: string[]): SaveImportResult => ({ status: "exists", kind: "workout", id: ids[0] ?? "", ids });
  if (plan.length && !todo.length) return exists(already);
  // Exercises the library doesn't have become the member's own exercises (initials tile), once per name; one done for time is logged as time.
  const unmatched = new Map<string, { name: string; timed: boolean }>();
  for (const e of todo.flatMap((w) => w.exercises)) {
    if (e.exerciseId) continue;
    const key = e.name.toLowerCase();
    const timed = timeDoseSeconds(e.reps) != null;
    unmatched.set(key, { name: e.name, timed: timed && (unmatched.get(key)?.timed ?? true) });
  }
  const muscle = MUSCLE_KEY[(v.result.muscles[0] ?? "").toLowerCase()] ?? "abs";
  const { ensureOwnExercises, dropUnusedExercises } = await import("./own-exercises.server");
  const made = await ensureOwnExercises(supabase, userId, [...unmatched.values()].map((e) => ({ name: e.name, primary_muscles: [muscle], equipment: "other", log_type: e.timed ? "timed" : "reps" })), true);
  const own = new Map([...unmatched.keys()].map((key, i) => [key, made.ids[i] ?? ""]));
  const created: string[] = [];
  for (const w of todo) {
    const exercises = cleanCircuits(w.exercises.flatMap((e) => {
      const exerciseId = e.exerciseId ?? own.get(e.name.toLowerCase());
      return exerciseId ? [importedWorkoutItem(e, exerciseId)] : [];
    }));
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
      await dropUnusedExercises(supabase, userId, made.created);
      throw new Error(saved.error?.message ?? "Could not save");
    }
    created.push(saved.data.id as string);
  }
  if (created.length) return { status: "saved", kind: "workout", id: created[0] ?? "", ids: created };
  await dropUnusedExercises(supabase, userId, made.created);
  const now = [...(await savedBefore()).values()];
  return now.length ? exists(now) : { status: "unclear" };
}

/** One normal meal per meal idea, in the reel's order (a one-meal reel is one meal with no idea number). Meals saved before are left alone. */
async function saveMeal(ctx: Ctx, v: ImportView, servings: number): Promise<SaveImportResult> {
  const { mealAccess } = await import("./meals.server");
  const { admin, under18 } = await mealAccess(ctx);
  // A batch recipe is saved for the chosen number of servings; everything else is saved whole.
  const plan = mealsToSave(scaleImportResult(v.result, servings));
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
export async function saveImportServer(ctx: Ctx, shortcode: string, servings = 1, rounds: Readonly<Record<string, number>> = {}): Promise<SaveImportResult> {
  const v = await loadImport(shortcode, ctx.userId);
  if (!v) return { status: "missing" };
  if (v.result.kind === "workout") return saveWorkout(ctx, v, rounds);
  if (v.result.kind === "meal") return saveMeal(ctx, v, servings);
  return { status: "unclear" };
}

/** Whether calorie and macro numbers may be shown to this member (never under 18). */
export async function viewerUnder18(ctx: Ctx): Promise<boolean> {
  const { data } = await ctx.supabase.rpc("get_my_app_prefs");
  const pref = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  return !canSeeNutrition((pref?.["birthday"] as string | null) ?? null);
}
