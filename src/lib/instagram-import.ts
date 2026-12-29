import { clampSets } from "./workout-builder";
import { timeDoseSeconds, workoutMinutes } from "./workout-dose";
import { cleanCircuits, clampRest, clampRounds, roundDose, workText, type Circuit } from "./workout-circuit";
import { foodRelevance, foodWords } from "./food-search";
import { foodNutrition, shownUnit, type Food, type MealFood, type Nutrition, type Portion } from "./meals";

/**
 * Import a workout or a meal from an Instagram reel: the pure rules.
 * Link parsing, result shaping, exercise matching, totals and wording live
 * here so the server, the in-app screens and the public page agree.
 */

export const SHORTCODE = /^[A-Za-z0-9_-]{5,40}$/;
export function isShortcode(v: unknown): v is string {
  return typeof v === "string" && SHORTCODE.test(v);
}

export type ReelLink = { shortcode: string; url: string };

/** An instagram.com /reel/, /reels/ or /p/ link (with or without a username in front); query and hash are dropped. */
export function parseInstagramUrl(input: unknown): ReelLink | null {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  if (!raw || raw.length > 500) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (!/^(?:www\.|m\.)?instagram\.com$/i.test(u.hostname)) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  // "/reel/<code>" or "/<username>/reel/<code>"
  const at = parts.length >= 3 ? 1 : 0;
  const type = parts[at];
  const code = parts[at + 1];
  if (type !== "reel" && type !== "reels" && type !== "p") return null;
  if (parts.length > at + 2 || !isShortcode(code)) return null;
  if (at === 1 && !/^[A-Za-z0-9._]{1,30}$/.test(parts[0] ?? "")) return null;
  return { shortcode: code, url: `https://www.instagram.com/${type === "p" ? "p" : "reel"}/${code}/` };
}

/** "instagram.com/reel/Dg_cYhMx55z": the link as the "Copied link" card shows it before anything is fetched. */
export function shortReelUrl(link: Pick<ReelLink, "url">): string {
  return link.url.replace(/^https?:\/\/(?:www\.)?/, "").replace(/\/$/, "");
}

/** The first Instagram reel link inside copied text (people often copy a caption with the link). */
export function findInstagramLink(text: unknown): ReelLink | null {
  if (typeof text !== "string") return null;
  for (const token of text.split(/\s+/)) {
    const link = parseInstagramUrl(token.replace(/[),.;]+$/, ""));
    if (link) return link;
  }
  return null;
}

export type ImportKind = "workout" | "meal" | "unclear";
export type ImportExercise = {
  /** Library name when matched, otherwise the name from the reel. */
  name: string;
  sets: number;
  reps: string;
  notes?: string;
  /** Rest after each set in seconds, only when the reel shows it. */
  restSeconds?: number;
  /** The circuit it belongs to; `sets` is then its number of rounds. */
  circuit?: Circuit;
  /** What the reel does it with, as the model saw it; only used to pick the library exercise. */
  equipment?: string;
  exerciseId: string | null;
  image: string | null;
  primary: string[];
};
/** One day of a reel that splits its workout into days or sessions. */
export type ImportDay = {
  dayNumber: number;
  /** "<routine title>: Day N", the name the day is saved under. */
  title: string;
  /** Short label from the reel, "Quads" or "Hamstrings & Glutes"; may be empty. */
  focus: string;
  exercises: ImportExercise[];
};
export type ImportFood = {
  name: string;
  amount: number;
  unit: string;
  /** Weight of the whole amount, when it could be estimated. */
  grams: number | null;
  section?: string;
  /** Plain name to look the food up by in the food database ("chicken breast", "white rice"). */
  lookup?: string;
  /** For the whole amount, not per 100 g. */
  nutrition: Nutrition;
  /** True when the numbers are the model's estimate because the food database had no match. */
  estimated?: true;
};
/** A food of a meal idea. `estimated` is about the amount: true when the reel showed the plate but not the portion, so a typical one was filled in. */
export type ImportIdeaFood = Omit<ImportFood, "estimated" | "section"> & {
  estimated: boolean;
  /** True when the calories and macros are the model's estimate because the food database had no match. */
  estimatedNumbers?: true;
};
/** One meal of a reel that presents several separate meals (a food rotation, "5 dinner ideas"). */
export type ImportIdea = {
  ideaNumber: number;
  title: string;
  emoji: string;
  foods: ImportIdeaFood[];
};
/**
 * How a result was made. Version 2: the model only names foods and amounts,
 * and the numbers come from the food database. Version 3: exercises match
 * the library by equipment and movement. Version 4: a workout split into
 * days keeps them apart. Version 5: a reel of several separate meals
 * comes back as meal ideas. Version 6: a batch recipe carries how many
 * servings it makes, the creator's own numbers and its parts, and lookups
 * respect raw, cooked and "sugar free" style words. Version 7: exercises are
 * named from the whole repetition, and rest shown on screen is kept. Version
 * 8: exercises done back to back come back as circuits. Older
 * cached results are refreshed on their next read.
 */
export const IMPORT_RESULT_VERSION = 8;
export type ServingsSource = "stated" | "estimated";
export type ImportResult = {
  /** Missing on results saved before versions existed. */
  version?: number;
  /** What the model was given: the video itself, or only caption, transcript and cover. */
  read?: "video" | "text";
  /** Only on a result read without the video: every exercise and food in it was checked against the caption, the transcript or words quoted from the cover. */
  grounded?: true;
  /** When the video was last tried and could not be watched (ISO time); the next try waits an hour. */
  videoTriedAt?: string;
  kind: ImportKind;
  title: string;
  complete: boolean;
  missing: string;
  muscles: string[];
  /** Every exercise in order; for a reel split into days, all days one after the other. */
  exercises: ImportExercise[];
  /** Only for a workout the reel splits into two or more days; a one-day reel has none. */
  days?: ImportDay[];
  /** The foods of one meal (a full day keeps them under sections); empty for meal ideas. */
  foods: ImportFood[];
  /** Only for a reel that presents two or more separate meals; each one saves as its own meal. */
  mealIdeas?: ImportIdea[];
  /** Only for one meal that is a batch: how many servings the WHOLE recipe makes (2 or more). The foods stay whole-batch amounts. */
  servings?: number;
  /** "stated" when the reel or caption gives the number, "estimated" when it was counted from the containers shown. */
  servingsSource?: ServingsSource;
  /** What the creator says one serving has, when the reel or caption states it. Never used for our own numbers. */
  creatorPerServing?: { calories?: number; protein?: number };
  /** True when the sections are the parts of one recipe ("Chicken", "Potatoes"), not the meals of a day. */
  recipeParts?: true;
};

/** Missing versions and older results need the current import logic, not a cache hit. */
export function isCurrentImportResult(result: ImportResult | null | undefined): result is ImportResult {
  return typeof result?.version === "number" && result.version >= IMPORT_RESULT_VERSION;
}

/* ── A reel that could not be watched ──────────────────────────────── */

/** A reel whose video could not be watched gets one new try per hour. */
export const VIDEO_RETRY_MS = 3_600_000;

/**
 * What an import does with the result stored for a reel. A result read from
 * the video is final. One read without the video is not: the video is tried
 * again (at most once an hour per reel, or at once when the member asks), and
 * until then it is served only if it was checked against the reel's own
 * words; one saved before that check existed is read again from the text.
 */
export type StoredResultPlan = "read" | "serve" | "retry_video" | "reread_text";
export function storedResultPlan(result: ImportResult | null | undefined, now: number = Date.now(), asked = false): StoredResultPlan {
  if (!isCurrentImportResult(result)) return "read";
  if (result.read !== "text") return "serve";
  const tried = Date.parse(result.videoTriedAt ?? "");
  if (asked || !Number.isFinite(tried) || now - tried >= VIDEO_RETRY_MS) return "retry_video";
  return result.grounded ? "serve" : "reread_text";
}

/** A result that can be opened, completed with screenshots or saved as it is: current, and never an unchecked read without the video. */
export function isTrustedImportResult(result: ImportResult | null | undefined): result is ImportResult {
  return isCurrentImportResult(result) && (result.read !== "text" || result.grounded === true);
}

/** The video could not be watched and nothing in the caption, transcript or cover names an exercise or a food. */
export function isUnwatched(result: Pick<ImportResult, "kind" | "read">): boolean {
  return result.kind === "unclear" && result.read === "text";
}

export type ImportView = {
  shortcode: string;
  sourceUrl: string;
  creator: string | null;
  thumbnailUrl: string | null;
  caption: string;
  result: ImportResult;
};

export const FOOD_UNITS = ["g", "oz", "ml", "cup", "tbsp", "tsp", "piece", "slice", "scoop", "serving"] as const;
const MAX_ITEMS = 30;
const MAX_SERVINGS = 50;
const MAX_REST_SECONDS = 600;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? n : null;
};
const round1 = (n: number) => Math.round((n + Number.EPSILON) * 10) / 10;

/** "10-12" becomes "10–12"; anything else stays a short string ("10 each", "30 sec", "AMRAP"). */
export function cleanImportReps(v: unknown): string {
  const s = text(typeof v === "number" ? String(v) : v, 20);
  return s.replace(/^(\d+)\s*(?:-|to)\s*(\d+)/i, "$1–$2");
}

/** "Breakfast", "Meal 1", "Pre-workout": first letter up, the rest as written. */
export function cleanSection(v: unknown): string {
  const s = text(v, 30);
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * Turns whatever the model returned into a safe result. Exercises come out
 * unmatched (the server matches them against the library afterwards).
 */
export function shapeImportResult(raw: unknown): ImportResult {
  const r = rec(raw);
  const tagged: Tagged[] = withImportCircuits(list(rec(r["workout"])["exercises"] ?? r["exercises"]).flatMap((e) => {
    const x = rec(e);
    const name = text(x["name"], 80);
    if (!name) return [];
    const notes = text(x["notes"], 120);
    const equipment = text(x["equipment"], 20).toLowerCase();
    const rest = Math.round(num(x["restSeconds"]) ?? 0);
    const day = Math.round(Number(x["day"]));
    const group = Math.round(Number(x["circuit"]));
    return [{ group: group >= 1 && group <= 99 ? group : 0, day: day >= 1 && day <= 99 ? day : 1, name, sets: clampSets(Number(x["sets"]) || 3), reps: cleanImportReps(x["reps"]), ...(notes ? { notes } : {}), ...(rest > 0 && rest <= MAX_REST_SECONDS ? { restSeconds: rest } : {}), ...(equipment ? { equipment } : {}), exerciseId: null, image: null, primary: [] }];
  }).slice(0, MAX_ITEMS), rec(r["workout"])["circuits"] ?? r["circuits"]);
  const focusOf = new Map(list(rec(r["workout"])["days"] ?? r["days"]).map((d) => [Math.round(Number(rec(d)["number"] ?? rec(d)["dayNumber"])), text(rec(d)["focus"], 30)]));
  const exercises: ImportExercise[] = tagged.map(({ day: _day, ...e }) => e);
  const foods: ImportFood[] = list(rec(r["meal"])["foods"] ?? r["foods"]).flatMap((f) => shapeFood(f) ?? []).slice(0, MAX_ITEMS);
  const ideas = shapeIdeas(rec(r["meal"])["mealIdeas"] ?? r["mealIdeas"]);
  const asked = r["kind"] === "workout" || r["kind"] === "meal" ? r["kind"] : "unclear";
  // The kind must have something behind it; otherwise there is nothing to save.
  // Several separate meals are meal ideas; foods listed directly are one meal (or one full day), and that reading wins when both arrive.
  const mealIdeas = !foods.length && ideas.length >= 2 ? ideas : null;
  // A lone idea is simply one meal.
  const single: ImportFood[] = foods.length || mealIdeas ? foods : (ideas[0]?.foods ?? []).map(plainFood);
  const kind: ImportKind = asked === "workout" && exercises.length ? "workout" : asked === "meal" && (single.length || mealIdeas) ? "meal" : "unclear";
  const muscles = list(rec(r["workout"])["muscles"] ?? r["muscles"]).map((m) => text(m, 20)).filter(Boolean).slice(0, 4);
  const title = text(r["title"], 60) || (kind === "workout" ? "Imported workout" : kind === "meal" ? "Imported meal" : "");
  const days = kind === "workout" ? splitDays(title, tagged, focusOf) : null;
  // Servings, the creator's numbers and recipe parts belong to one meal only: a full day and meal ideas stay as they are.
  const meal = rec(r["meal"]);
  const parts = (r["sectionKind"] ?? meal["sectionKind"]) === "recipe" && single.some((f) => f.section);
  const oneMeal = kind === "meal" && !mealIdeas && (parts || new Set(single.flatMap((f) => f.section ?? [])).size < 2);
  const servings = oneMeal ? Math.round(num(r["servings"] ?? meal["servings"]) ?? 0) : 0;
  const says = rec(r["creatorPerServing"] ?? meal["creatorPerServing"]);
  const stated = (v: unknown) => { const n = num(v); return n && n > 0 ? Math.round(n) : null; };
  const creator = oneMeal ? { calories: stated(says["calories"]), protein: stated(says["protein"]) } : { calories: null, protein: null };
  return {
    kind,
    title,
    complete: kind !== "unclear" && r["complete"] !== false,
    missing: text(r["missing"], 160),
    muscles: kind === "workout" ? muscles : [],
    exercises: kind === "workout" ? (days ? days.flatMap((d) => d.exercises) : exercises) : [],
    ...(days ? { days } : {}),
    foods: kind === "meal" ? single : [],
    ...(kind === "meal" && mealIdeas ? { mealIdeas } : {}),
    ...(servings >= 2 && servings <= MAX_SERVINGS ? { servings, servingsSource: (r["servingsSource"] ?? meal["servingsSource"]) === "stated" ? "stated" as const : "estimated" as const } : {}),
    ...(creator.calories || creator.protein ? { creatorPerServing: { ...(creator.calories ? { calories: creator.calories } : {}), ...(creator.protein ? { protein: creator.protein } : {}) } } : {}),
    ...(oneMeal && parts ? { recipeParts: true as const } : {}),
  };
}

type Tagged = ImportExercise & { day: number };

/**
 * The circuits of a reel. Only a group the model named and gave a reason for
 * counts; the rounds are what the reel says and 1 when it gives no number.
 * A rest after the round that the reel does not show is the rest between the
 * exercises, because then the same timer simply runs on.
 */
function withImportCircuits(exercises: readonly (Tagged & { group: number })[], raw: unknown): Tagged[] {
  const said = new Map(list(raw).map((c) => [Math.round(Number(rec(c)["number"])), rec(c)]));
  const ids = new Map<string, Circuit>();
  const lastAt = new Map(exercises.map((e, n) => [`${e.day}-${e.group}`, n]));
  const items = exercises.map(({ group, ...e }, n): Tagged => {
    const c = said.get(group);
    if (!group || !c || !text(c["evidence"], 300)) return e;
    const members = exercises.filter((x) => x.group === group && x.day === e.day);
    const shown = num(c["restBetween"]) ?? members.slice(0, -1).find((m) => m.restSeconds)?.restSeconds ?? 0;
    const between = clampRest(shown);
    const last = members[members.length - 1];
    const key = `${e.day}-${group}`;
    const circuit = ids.get(key) ?? { id: `c${ids.size + 1}`, rounds: clampRounds(num(c["rounds"]) || 1), restAfterRound: clampRest(num(c["restAfterRound"]) ?? last?.restSeconds ?? between) };
    ids.set(key, circuit);
    const { restSeconds, ...rest } = e;
    // The last one's own rest was the rest after the round.
    const own = n !== lastAt.get(key) && restSeconds ? restSeconds : between;
    return { ...rest, sets: circuit.rounds, ...(own > 0 ? { restSeconds: own } : {}), circuit };
  });
  // Each day on its own: a circuit never runs over into the next day.
  const days = [...new Set(items.map((i) => i.day))];
  return ids.size ? cleanCircuits(days.flatMap((d) => items.filter((i) => i.day === d))) : items;
}

/** The circuits of a result in the model's own form, for asking it to complete the result. */
export function importCircuits(result: Pick<ImportResult, "exercises">) {
  const seen = new Map(result.exercises.flatMap((e) => (e.circuit ? [[e.circuit.id, { circuit: e.circuit, between: e.restSeconds ?? null }] as const] : [])));
  return [...seen.values()].map(({ circuit: c, between }) => ({ number: Number(c.id.slice(1)), evidence: "found before", rounds: c.rounds, restBetween: between, restAfterRound: c.restAfterRound }));
}

/** The import with the rounds the member chose, by circuit id. */
export function withRounds(result: ImportResult, rounds: Readonly<Record<string, number>>): ImportResult {
  return mapImportExercises(result, (e) => {
    const n = e.circuit ? rounds[e.circuit.id] : undefined;
    return e.circuit && n !== undefined ? { ...e, sets: clampRounds(n), circuit: { ...e.circuit, rounds: clampRounds(n) } } : e;
  });
}

/** Rounds as sent or stored by a phone: only numbers from 1 to 20, by circuit id. */
export function readRounds(v: unknown): Record<string, number> {
  return Object.fromEntries(Object.entries(rec(v)).slice(0, MAX_ITEMS).flatMap(([id, n]) => (/^c\d{1,2}$/.test(id) && typeof n === "number" && Number.isFinite(n) ? [[id, clampRounds(n)]] : [])));
}

function shapeFood(f: unknown): ImportFood | null {
  const x = rec(f);
  const name = text(x["name"], 200);
  if (!name) return null;
  const unit = (FOOD_UNITS as readonly string[]).includes(String(x["unit"])) ? String(x["unit"]) : "serving";
  const amount = num(x["amount"]);
  const grams = num(x["grams"]);
  const section = cleanSection(x["section"]);
  const lookup = text(x["lookup"], 60);
  return {
    name,
    amount: amount && amount > 0 ? round1(amount) : 1,
    unit,
    grams: grams && grams > 0 ? round1(grams) : unit === "g" && amount ? round1(amount) : null,
    ...(section ? { section } : {}),
    ...(lookup ? { lookup } : {}),
    nutrition: { calories: num(x["calories"]), protein: num(x["protein"]), carbs: num(x["carbs"]), fat: num(x["fat"]) },
  };
}

/* ── Servings of a batch recipe ────────────────────────────────────── */

/** How many servings the whole recipe makes; 1 for a single plated meal, a full day and meal ideas. */
export function importServings(result: Pick<ImportResult, "kind" | "servings" | "mealIdeas">): number {
  const n = result.kind === "meal" && !isMealIdeas(result) ? Math.round(result.servings ?? 1) : 1;
  return n >= 2 ? n : 1;
}

/** The stepper's range: 1 up to what the recipe makes. Anything else becomes the nearest end, and 1 when there is no number. */
export function clampServings(chosen: unknown, servings: number): number {
  const n = Math.round(Number(chosen));
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), Math.max(1, servings)) : 1;
}

/** "Recipe makes 5", or "Recipe makes about 5" when the number was counted from the video. */
export function servingsLine(result: Pick<ImportResult, "kind" | "servings" | "servingsSource" | "mealIdeas">): string {
  return `Recipe makes ${result.servingsSource === "estimated" ? "about " : ""}${importServings(result)}`;
}

/** "580 cal · 55 g protein": only the parts the creator stated; null when neither was. */
export function creatorNumbers(result: Pick<ImportResult, "creatorPerServing">): string | null {
  const c = result.creatorPerServing;
  const parts = [c?.calories ? `${c.calories.toLocaleString("en-US")} cal` : null, c?.protein ? `${c.protein.toLocaleString("en-US")} g protein` : null].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/** An amount for part of the batch: grams and ml as whole numbers, everything else to the nearest ¼ (never under ¼). A spoon amount under ½ tbsp is given in teaspoons. */
export function scaleAmount(amount: number, unit: string, ratio: number): { amount: number; unit: string } {
  const v = amount * ratio;
  const quarter = (n: number) => Math.max(0.25, Math.round(n * 4) / 4);
  if (unit === "g" || unit === "ml") return { amount: Math.max(1, Math.round(v)), unit };
  if (unit === "oz") return { amount: Math.max(0.1, round1(v)), unit };
  if (unit === "tbsp" && v < 0.5) return { amount: quarter(v * 3), unit: "tsp" };
  return { amount: quarter(v), unit };
}

/** One food of a batch for `chosen` of its `servings`: amount, weight and numbers all scale; the whole batch comes back untouched. */
export function scaleImportFood(f: ImportFood, chosen: number, servings: number): ImportFood {
  const ratio = clampServings(chosen, servings) / Math.max(1, servings);
  if (ratio === 1) return f;
  const scaled = scaleAmount(f.amount, f.unit, ratio);
  return {
    ...f,
    ...scaled,
    grams: scaled.unit === "g" ? scaled.amount : f.grams ? round1(f.grams * ratio) : null,
    nutrition: Object.fromEntries(KEYS.map((k) => [k, f.nutrition[k] == null ? null : round1((f.nutrition[k] ?? 0) * ratio)])) as Nutrition,
  };
}

/** What the review shows and what saving stores for the chosen count. A single meal, a full day and meal ideas come back as they are. */
export function scaleImportResult(result: ImportResult, chosen: number): ImportResult {
  const servings = importServings(result);
  return servings > 1 ? { ...result, foods: result.foods.map((f) => scaleImportFood(f, chosen, servings)) } : result;
}

/* ── Meal ideas ────────────────────────────────────────────────────── */

const MAX_IDEAS = 12;
const MAX_IDEA_FOODS = 12;

const EMOJI_BY_WORD: [RegExp, string][] = [
  [/taco|burrito|wrap|fajita/, "🌮"], [/salmon|fish|tuna|cod|prawn|shrimp|seafood/, "🐟"], [/steak|sirloin|ribeye/, "🥩"],
  [/egg|omelet/, "🍳"], [/chicken|turkey/, "🍗"], [/salad/, "🥗"], [/pasta|spaghetti|noodle/, "🍝"], [/burger/, "🍔"], [/pizza/, "🍕"],
  [/soup|stew|slow cook|curry|chili/, "🍲"], [/oat|porridge|yogurt|yoghurt|granola|cereal/, "🥣"], [/smoothie|shake/, "🥤"],
  [/sandwich|toast|bagel/, "🥪"], [/rice|bowl/, "🍚"], [/beef|mince|lamb|pork|meat/, "🥩"], [/fruit|berry|berries/, "🍓"],
];
/** An emoji that fits a meal, going by its title first and then by its foods; used when the reel's reading gave none. */
export function ideaEmoji(title: string, foods: readonly { name: string }[] = []): string {
  for (const words of [title, foods.map((f) => f.name).join(" ")]) {
    const hit = EMOJI_BY_WORD.find(([re]) => new RegExp(`\\b(?:${re.source})`).test(words.toLowerCase()));
    if (hit) return hit[1];
  }
  return "🍽️";
}

function shapeIdeas(raw: unknown): ImportIdea[] {
  return list(raw).flatMap((i) => {
    const x = rec(i);
    const foods: ImportIdeaFood[] = list(x["foods"]).flatMap((f) => {
      const food = shapeFood(f);
      if (!food) return [];
      const { section: _section, ...rest } = food;
      return [{ ...rest, estimated: rec(f)["estimated"] === true }];
    }).slice(0, MAX_IDEA_FOODS);
    if (!foods.length) return [];
    const emoji = text(x["emoji"], 8);
    return [{ title: text(x["title"], NAME_MAX), emoji: /\p{Extended_Pictographic}/u.test(emoji) ? emoji : "", foods }];
  }).slice(0, MAX_IDEAS).map((idea, i) => {
    const title = idea.title || `Meal ${i + 1}`;
    return { ideaNumber: i + 1, title, emoji: idea.emoji || ideaEmoji(title, idea.foods), foods: idea.foods };
  });
}

/** An idea's food as a normal imported food: the amount stays, the "estimated" marks do not. */
function plainFood(f: ImportIdeaFood): ImportFood {
  const { estimated: _estimated, estimatedNumbers: _numbers, ...rest } = f;
  return rest;
}

/** A reel that saves as several meals. */
export function isMealIdeas(result: Pick<ImportResult, "kind" | "mealIdeas">): result is Pick<ImportResult, "kind"> & { mealIdeas: ImportIdea[] } {
  return result.kind === "meal" && (result.mealIdeas?.length ?? 0) >= 2;
}

/** True when any amount was filled in because the reel did not show it (the yellow note). */
export function hasEstimatedAmounts(result: ImportResult): boolean {
  return isMealIdeas(result) && result.mealIdeas.some((i) => i.foods.some((f) => f.estimated));
}

const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
/** "Sirloin steak ~200 g · roast potatoes ~150 g · asparagus ~6 pieces": "~" only before an estimated amount. */
export function ideaFoodsLine(idea: Pick<ImportIdea, "foods">): string {
  return idea.foods.map((f, i) => `${i ? lowerFirst(f.name) : f.name} ${f.estimated ? "~" : ""}${importFoodAmount(f)}`).join(" · ");
}

/** The two chips of a meal idea, "~560 cal" and "~52 g protein"; "~" when an amount or a number behind them is estimated. Null where there is no number (always under 18). */
export function ideaChips(idea: Pick<ImportIdea, "foods">): { calories: string | null; protein: string | null } {
  const t = importTotals(idea.foods);
  const about = idea.foods.some((f) => f.estimated || f.estimatedNumbers) ? "~" : "";
  return {
    calories: t.calories != null ? `${about}${t.calories.toLocaleString("en-US")} cal` : null,
    protein: t.protein != null ? `${about}${t.protein.toLocaleString("en-US")} g protein` : null,
  };
}

/** What saving creates: one normal meal per idea in the reel's order, or the single meal of a one-meal reel (no idea number). */
export function mealsToSave(result: ImportResult): { idea: number | null; name: string; foods: ImportFood[] }[] {
  if (result.kind !== "meal") return [];
  if (!isMealIdeas(result)) return [{ idea: null, name: result.title.slice(0, NAME_MAX), foods: result.foods }];
  return result.mealIdeas.map((i) => ({ idea: i.ideaNumber, name: i.title.slice(0, NAME_MAX), foods: i.foods.map(plainFood) }));
}

/** The same change applied to every food of every idea (nutrition lookup, under-18 stripping). */
export function mapIdeaFoods(result: ImportResult, change: (f: ImportIdeaFood) => ImportIdeaFood): ImportResult {
  return result.mealIdeas ? { ...result, mealIdeas: result.mealIdeas.map((i) => ({ ...i, foods: i.foods.map(change) })) } : result;
}

/* ── Days ──────────────────────────────────────────────────────────── */

const MAX_DAYS = 7;
const NAME_MAX = 60;

/** "Optimal legs: Day 1": the routine title, shortened if needed so the whole name fits a workout name. */
export function dayTitle(routine: string, dayNumber: number): string {
  const tail = `: Day ${dayNumber}`;
  return `${routine.trim().slice(0, NAME_MAX - tail.length).trim() || "Imported workout"}${tail}`;
}

/**
 * The days of a workout reel, in the reel's order and numbered 1, 2, 3…
 * Null when everything belongs to one day: that reel stays one workout.
 */
function splitDays(routine: string, exercises: readonly (ImportExercise & { day: number })[], focusOf: ReadonlyMap<number, string>): ImportDay[] | null {
  const numbers = [...new Set(exercises.map((e) => e.day))].sort((a, b) => a - b);
  if (numbers.length < 2) return null;
  // More days than a routine has means the reel was misread; keep the extra ones in the last day rather than dropping them.
  const kept = numbers.slice(0, MAX_DAYS);
  const last = kept[kept.length - 1] ?? 1;
  return kept.map((n, i) => ({
    dayNumber: i + 1,
    title: dayTitle(routine, i + 1),
    focus: focusOf.get(n) ?? "",
    exercises: exercises.filter((e) => (n === last ? e.day >= n : e.day === n)).map(({ day: _day, ...e }) => e),
  }));
}

/** The days again under another routine title (the screenshots fallback keeps the first title). */
export function retitleDays(result: ImportResult, title: string): ImportResult {
  return { ...result, title, ...(result.days ? { days: result.days.map((d) => ({ ...d, title: dayTitle(title, d.dayNumber) })) } : {}) };
}

/** A reel that saves as several workouts. */
export function isMultiDay(result: Pick<ImportResult, "kind" | "days">): result is Pick<ImportResult, "kind"> & { days: ImportDay[] } {
  return result.kind === "workout" && (result.days?.length ?? 0) >= 2;
}

/** The same change applied to every exercise, wherever it sits (the flat list and each day stay in step). */
export function mapImportExercises(result: ImportResult, change: (e: ImportExercise) => ImportExercise): ImportResult {
  if (!result.days) return { ...result, exercises: result.exercises.map(change) };
  const days = result.days.map((d) => ({ ...d, exercises: d.exercises.map(change) }));
  return { ...result, days, exercises: days.flatMap((d) => d.exercises) };
}

/** "2 WORKOUTS · 2 DAYS" */
export function importKicker(result: ImportResult): string {
  if (isMealIdeas(result)) return `${result.mealIdeas.length} MEALS · MEAL IDEAS`;
  if (result.kind === "meal") return "MEAL";
  const n = isMultiDay(result) ? result.days.length : 1;
  return n > 1 ? `${n} WORKOUTS · ${n} DAYS` : "WORKOUT";
}

/** "3 exercises · 9 sets · ~40 min" */
export function importDayLine(day: Pick<ImportDay, "exercises">): string {
  const s = importWorkoutStats(day.exercises);
  return `${count(s.exercises, "exercise")} · ${workText(day.exercises, s.sets)} · ~${s.minutes} min`;
}

/** One exercise as a saved workout keeps it. A time dose keeps its words and its seconds, so every screen and the logger read it as time. */
export function importedWorkoutItem(e: ImportExercise, exerciseId: string) {
  const seconds = timeDoseSeconds(e.reps);
  return {
    exerciseId,
    sets: e.sets,
    ...(e.reps ? { reps: e.reps } : {}),
    ...(seconds ? { seconds } : {}),
    ...(e.restSeconds ? { restSeconds: e.restSeconds } : {}),
    ...(e.notes ? { tip: e.notes } : {}),
    ...(e.circuit ? { circuit: e.circuit } : {}),
  };
}

/** "Day 1 · Quads", or just "Day 1" when the reel gave the day no focus. */
export function dayLabel(day: Pick<ImportDay, "dayNumber" | "focus">): string {
  return `Day ${day.dayNumber}${day.focus ? ` · ${day.focus}` : ""}`;
}

/** What saving creates: one workout per day in day order, or the single workout of a one-day reel (no day number). */
export function workoutsToSave(result: ImportResult): { day: number | null; name: string; exercises: ImportExercise[] }[] {
  if (result.kind !== "workout") return [];
  if (!isMultiDay(result)) return [{ day: null, name: result.title.slice(0, NAME_MAX), exercises: result.exercises }];
  return result.days.map((d) => ({ day: d.dayNumber, name: d.title.slice(0, NAME_MAX), exercises: d.exercises }));
}

/* ── Exercise matching ─────────────────────────────────────────────── */

const ALIAS: Record<string, string> = {
  db: "dumbbell", dumbell: "dumbbell", dumbbells: "dumbbell", bb: "barbell", kb: "kettlebell", kettlebells: "kettlebell",
  pulldown: "pull down", pulldowns: "pull down", pushup: "push up", pushups: "push up", pullup: "pull up", pullups: "pull up",
  chinup: "chin up", chinups: "chin up", situp: "sit up", situps: "sit up", stepup: "step up", stepups: "step up",
  rdl: "romanian deadlift", ohp: "overhead press", deadlifts: "deadlift", flyes: "fly", flye: "fly", flies: "fly",
  bw: "bodyweight", banded: "band", ups: "up", rdls: "romanian deadlift", skullcrusher: "skull crusher", skullcrushers: "skull crusher",
};
const FILLER = new Set(["the", "a", "an", "with", "on", "to", "and", "of", "for", "exercise", "variation"]);

const singular = (w: string) =>
  w.length > 4 && /(?:ch|sh|ss|x)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;

/** Lower-case words with plurals, punctuation and common gym shorthand ironed out. */
export function exerciseWords(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .flatMap((w) => (w in ALIAS ? (ALIAS[w] ?? "").split(" ") : [w]))
    .map(singular)
    .filter((w) => w && !FILLER.has(w));
}

/** What an exercise is done with. Smith is its own kind: a Smith press is never a machine press. */
export type Gear = "barbell" | "dumbbell" | "kettlebell" | "cable" | "machine" | "smith" | "band" | "bodyweight";
const GEAR_WORD: Record<string, Gear> = {
  barbell: "barbell", dumbbell: "dumbbell", kettlebell: "kettlebell", cable: "cable", pulley: "cable",
  machine: "machine", smith: "smith", band: "band", bodyweight: "bodyweight",
};
/** Bars that are a barbell but also a different lift, so the word stays part of the movement. */
const BAR_KIND = new Set(["ez", "hexbar"]);

type Swap = [RegExp, string];
/** Whole-word phrase swaps; lookarounds keep the single spaces between words. */
const swap = (phrases: string, to: string): Swap => [new RegExp(`(?<= )(?:${phrases})(?= )`, "g"), to];
const run = (words: readonly string[], swaps: readonly Swap[]) =>
  swaps.reduce((s, [re, to]) => s.replace(re, to).replace(/ +/g, " "), ` ${words.join(" ")} `).trim().split(" ").filter(Boolean);

/** Equipment wording, ironed out before the equipment words are taken out of the name. */
const GEAR_PHRASES: Swap[] = [
  swap("body weight", "bodyweight"),
  swap("resistance band", "band"),
  swap("smith machine", "smith"),
  swap("plate loaded", "machine"),
  swap("reverse pec deck fly|reverse pec deck", "machine reverse fly"),
  swap("pec deck fly|pec deck|pec dec", "machine fly"),
  swap("ez curl bar|ez bar", "ez"),
  swap("hex bar|trap bar", "hexbar"),
  swap("t bar", "tbar"),
  swap("v bar", "vbar"),
  swap("straight bar", "straightbar"),
];
/** Different names for the same movement end up as the same words. */
const MOVE_PHRASES: Swap[] = [
  swap("single arm|one arm|1 arm|unilateral|single handed|one handed", "onearm"),
  swap("single legged|single leg|one leg|1 leg", "oneleg"),
  swap("wide grip", "widegrip"),
  swap("close grip|narrow grip", "closegrip"),
  swap("reverse grip|underhand grip|underhand|supinated grip|supinated", "reversegrip"),
  swap("neutral grip", "neutralgrip"),
  swap("overhand grip|overhand|pronated grip|pronated|flat|conventional|regular|standard|classic|traditional", ""),
  swap("alternate", "alternating"),
  swap("bent over lateral raise|bent over reverse fly|bent over fly|rear delt reverse fly|rear deltoid fly|rear delt fly|rear delt raise|rear fly", "reverse fly"),
  swap("bent over", "bentover"),
  swap("side lateral raise|side lateral|side raise|lat raise", "lateral raise"),
  swap("military press|overhead press|strict press|shoulder press", "shoulder press"),
  swap("straight arm lat pull down", "straight arm pull down"),
  [/(?<= )(?<!lat |arm )pull down(?= )/g, "lat pull down"],
  swap("push down|press down|pressdown", "pushdown"),
  swap("chest fly|pec fly", "fly"),
  swap("bicep curl", "curl"),
  swap("hamstring curl", "leg curl"),
  swap("quad extension", "leg extension"),
  swap("back squat", "squat"),
  swap("stiff legged", "stiff leg"),
];

/** Posture words that do not change the movement, on either side. */
const POSTURE = new Set(["seated", "standing", "bentover", "kneeling"]);
/** Detail a reel may add that the library's plain version leaves out; never the other way round. */
const REEL_DETAIL = new Set(["onearm", "alternating", "widegrip", "rope"]);
/** Lifts everyone means with a barbell unless they say otherwise. */
const BARBELL_BY_DEFAULT = new Set(["bench press", "bench incline press", "bench decline press", "deadlift"]);

type Parsed = { raw: string[]; gear: Gear | null; usual: Gear | null; core: string; posture: Set<string>; detail: Set<string> };

function parseExercise(name: string): Parsed {
  const raw = exerciseWords(name);
  const words = run(raw, GEAR_PHRASES);
  const gears = words.flatMap((w) => (GEAR_WORD[w] ? [GEAR_WORD[w]] : BAR_KIND.has(w) ? ["barbell" as const] : []));
  const gear = gears.includes("smith") ? "smith" : gears[0] ?? null;
  const move = new Set(run(words.filter((w) => !GEAR_WORD[w]), MOVE_PHRASES));
  const posture = new Set([...move].filter((w) => POSTURE.has(w)));
  const detail = new Set([...move].filter((w) => REEL_DETAIL.has(w)));
  const core = new Set([...move].filter((w) => !POSTURE.has(w) && !REEL_DETAIL.has(w)));
  // A shoulder press on an incline bench is the seated shoulder press.
  if (core.has("incline") && core.has("shoulder") && core.has("press")) {
    core.delete("incline");
    posture.add("seated");
  }
  // "Incline dumbbell press" is an incline bench press, and "DB bench" a bench press.
  const tilted = core.has("incline") || core.has("decline");
  if (core.size === (tilted ? 2 : 1) && core.has("bench")) core.add("press");
  if (core.size === 2 && core.has("press") && tilted) core.add("bench");
  const key = [...core].sort().join(" ");
  const usual = BARBELL_BY_DEFAULT.has(key) || (key === "squat" && raw.includes("back")) ? "barbell" : null;
  return { raw, gear, usual, core: key, posture, detail };
}

const COLUMN_GEAR: Record<string, Gear> = {
  barbell: "barbell", dumbbell: "dumbbell", kettlebell: "kettlebell", cable: "cable", machine: "machine", band: "band", bodyweight: "bodyweight",
};

/** The equipment the model saw in the video ("smith machine", "dumbbells"); anything unclear is no hint. */
export function gearFromText(v: string | null | undefined): Gear | null {
  return parseExercise(v ?? "").gear;
}

/** Same equipment. A plain-named cable exercise ("Lat Pulldown") also answers to "machine"; nothing else crosses over. */
function sameGear(want: Gear, lib: { gear: Gear | null; named: boolean }): boolean {
  if (lib.gear === want) return true;
  if (want === "machine") return lib.gear === "cable" && !lib.named;
  if (want === "bodyweight") return lib.gear === null && !lib.named;
  return false;
}

const MUSCLE_GROUP: Record<string, string[]> = {
  legs: ["quads", "hamstrings", "glutes", "calves", "adductors", "abductors"],
  arms: ["biceps", "triceps", "forearms"],
  core: ["abs", "obliques", "lower back"],
};
function sharesMuscle(wanted: readonly string[], primary: readonly string[] | null | undefined): boolean {
  const want = wanted.flatMap((m) => [m.toLowerCase(), ...(MUSCLE_GROUP[m.toLowerCase()] ?? [])]);
  return (primary ?? []).some((p) => want.includes(p.toLowerCase()));
}

type ParsedLibrary<T> = { ex: T; p: Parsed; lib: { gear: Gear | null; named: boolean } }[];
const PARSED = new WeakMap<readonly LibraryExercise[], ParsedLibrary<LibraryExercise>>();
/** The library is read once per list, not once per exercise in the reel. */
function parseLibrary<T extends LibraryExercise>(library: readonly T[]): ParsedLibrary<T> {
  let parsed = PARSED.get(library);
  if (!parsed) {
    parsed = library.map((ex) => {
      const p = parseExercise(ex.name);
      return { ex, p, lib: { gear: p.gear ?? COLUMN_GEAR[ex.equipment ?? ""] ?? null, named: p.gear !== null } };
    });
    PARSED.set(library, parsed);
  }
  return parsed as ParsedLibrary<T>;
}

export type LibraryExercise = { id: string; name: string; equipment?: string | null; primary_muscles?: readonly string[] | null };
export type MatchHint = { equipment?: string | null | undefined; muscles?: readonly string[] | undefined };

/**
 * The library exercise a reel's exercise is, or null when none is certain.
 * A match needs the same equipment (whenever the reel names it) and the same
 * movement once synonyms are ironed out; posture words and reel-only detail
 * ("single arm", "seated") may differ. Among several that qualify, the
 * equipment seen in the video, then the plain library version, then shared
 * muscles and the closest wording decide. A tie stays unmatched.
 */
export function matchExercise<T extends LibraryExercise>(name: string, library: readonly T[], hint: MatchHint = {}): T | null {
  const want = parseExercise(name);
  if (!want.raw.length) return null;
  const key = want.raw.join(" ");
  const parsed = parseLibrary(library);
  const exact = parsed.find(({ p }) => p.raw.join(" ") === key);
  const seen = gearFromText(hint.equipment);
  // The same name is the same exercise, unless the video showed other equipment and the library has that version.
  if (exact && (!seen || sameGear(seen, exact.lib))) return exact.ex;
  if (!want.core) return exact?.ex ?? null;

  let pool = parsed.flatMap(({ ex, p, lib }) => {
    if (p.core !== want.core) return [];
    if ([...p.detail].some((w) => !want.detail.has(w))) return [];
    if (want.gear && !sameGear(want.gear, lib)) return [];
    const diffs =
      [...want.detail].filter((w) => !p.detail.has(w)).length +
      [...want.posture].filter((w) => !p.posture.has(w)).length +
      [...p.posture].filter((w) => !want.posture.has(w)).length;
    const words = new Set([...want.raw, ...p.raw]);
    const closeness = want.raw.filter((w) => p.raw.includes(w)).length / words.size;
    return [{ ex, lib, diffs, closeness, muscle: sharesMuscle(hint.muscles ?? [], ex.primary_muscles) }];
  });

  if (!want.gear) {
    // The reel's name did not say what it is done with: go by what the video showed, else the same name, else the library's
    // plain version, else only when the library has it with one kind of equipment and nothing else differs.
    const shownWith = seen ?? want.usual;
    const shown = shownWith ? pool.filter((c) => sameGear(shownWith, c.lib)) : [];
    const plain = pool.filter((c) => !c.lib.named);
    if (shown.length) pool = shown;
    else if (exact) return exact.ex;
    else if (plain.length) pool = plain;
    else if (new Set(pool.map((c) => c.lib.gear)).size > 1 || pool.every((c) => c.diffs > 0)) return null;
  }

  const rank = (c: (typeof pool)[number]) => [-c.diffs, c.muscle ? 1 : 0, c.closeness];
  const order = (a: number[], b: number[]) => a.reduce((d, v, i) => d || (b[i] ?? 0) - v, 0);
  const sorted = [...pool].sort((a, b) => order(rank(a), rank(b)));
  const [first, second] = sorted;
  if (!first || (second && order(rank(first), rank(second)) === 0)) return null;
  return first.ex;
}

/* ── Reading without the video: nothing is guessed ─────────────────── */

/** The reel's own words: what a read without the video may be built from. */
export type ReelWords = { caption: string; transcript: string };

const MUSIC_NOTE = /[\u266A-\u266C\u{1F3B5}\u{1F3B6}]/u;
const MUSIC_TAG = /[[(][^\])]*\b(?:music|singing|song|lyrics|instrumental)\b[^\])]*[\])]/gi;
/** The transcript without what is marked as music: a line with a music note is a lyric, and "[Music]" is not speech. */
export function spokenText(transcript: string): string {
  return transcript.split(/\n+/).filter((line) => !MUSIC_NOTE.test(line)).join("\n").replace(MUSIC_TAG, " ");
}
/** Hashtags and mentions are topics and names, never a list. */
const withoutTags = (s: string) => s.replace(/[#@][\p{L}\p{N}_.]+/gu, " ");
const quoteWords = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
/** True when `words` appear in `source` next to each other and in that order. */
function quotedIn(source: readonly string[], words: readonly string[]): boolean {
  if (!words.length) return false;
  for (let at = 0; at + words.length <= source.length; at++) {
    if (words.every((w, i) => source[at + i] === w)) return true;
  }
  return false;
}

/** Words that name a topic, a body part or a kind of session, never a movement. */
const NOT_A_MOVE = new Set([
  "shoulder", "delt", "deltoid", "back", "lat", "trap", "chest", "pec", "leg", "quad", "hamstring", "glute", "booty", "calve", "calf", "arm", "bicep", "tricep", "forearm", "core", "abs", "ab", "body", "upper", "lower", "full", "total",
  "workout", "training", "routine", "session", "day", "circuit", "superset", "set", "rep", "gym", "fitness", "exercise", "movement", "complete", "push", "pull",
]);
const movementWords = (s: string) => run(run(exerciseWords(s), GEAR_PHRASES).filter((w) => !GEAR_WORD[w]), MOVE_PHRASES);
/** The quote names this exercise: every movement word of the name is in it, and at least one of them is a movement. */
function exerciseNamedIn(name: string, quote: string): boolean {
  const need = movementWords(name).filter((w) => !POSTURE.has(w) && !REEL_DETAIL.has(w));
  const said = new Set(movementWords(quote));
  return need.some((w) => !NOT_A_MOVE.has(w)) && need.every((w) => said.has(w));
}
const NOT_A_FOOD = new Set(["meal", "food", "recipe", "dinner", "lunch", "breakfast", "snack", "healthy", "high", "low", "protein", "calorie", "macro", "diet", "day", "eat", "eating", "prep", "idea", "the", "and", "with"]);
/** The quote names this food: it shares a word of the food itself with the name or the lookup term. */
function foodNamedIn(name: string, lookup: string, quote: string): boolean {
  const said = new Set(foodWords(quote));
  return foodWords(`${name} ${lookup}`).some((w) => w.length > 2 && !NOT_A_FOOD.has(w) && said.has(w));
}

/**
 * The check behind "never guess". A read without the video gives each
 * exercise and food an `evidence` quote and its `source`. An item stays only
 * when the quote is really in the caption or the spoken transcript (hashtags,
 * mentions and marked music left out) and names that item; a `cover` quote
 * cannot be compared, so it must at least name the item in the words it
 * quotes. What is left is complete only when the model said the caption or
 * transcript gives the full list and nothing had to be dropped or came from
 * the cover. The quotes themselves are taken off again.
 */
export function groundTextRead(raw: unknown, words: ReelWords): { raw: Record<string, unknown>; kept: number; dropped: number } {
  const r = rec(raw);
  const caption = quoteWords(withoutTags(words.caption));
  const transcript = quoteWords(spokenText(words.transcript));
  let kept = 0;
  let dropped = 0;
  let fromCover = 0;
  const check = (items: unknown, named: (x: Rec, quote: string) => boolean): Rec[] =>
    list(items).flatMap((item) => {
      const { evidence, source, ...x } = rec(item);
      const quote = withoutTags(text(evidence, 300));
      const quoted = quoteWords(quote);
      const cover = source === "cover";
      const real = quoted.length > 0 && named(x, quote) && (cover || quotedIn(caption, quoted) || quotedIn(transcript, quoted));
      if (!real) {
        dropped++;
        return [];
      }
      kept++;
      if (cover) fromCover++;
      return [x];
    });
  const food = (x: Rec, quote: string) => foodNamedIn(text(x["name"], 200), text(x["lookup"], 60), quote);
  const workout = rec(r["workout"]);
  const meal = rec(r["meal"]);
  const exercises = check(workout["exercises"] ?? r["exercises"], (x, quote) => exerciseNamedIn(text(x["name"], 80), quote));
  // A circuit counts only when the words that say it are really in the caption or the transcript.
  const circuits = list(workout["circuits"] ?? r["circuits"]).filter((c) => {
    const quoted = quoteWords(withoutTags(text(rec(c)["evidence"], 300)));
    return quoted.length > 0 && (quotedIn(caption, quoted) || quotedIn(transcript, quoted));
  });
  const foods = check(meal["foods"] ?? r["foods"], food);
  const mealIdeas = list(meal["mealIdeas"] ?? r["mealIdeas"]).flatMap((idea) => {
    const left = check(rec(idea)["foods"], food);
    return left.length ? [{ ...rec(idea), foods: left }] : [];
  });
  const { workout: _workout, meal: _meal, ...flat } = r;
  return {
    raw: {
      ...meal, ...workout, ...flat, exercises, circuits, foods, mealIdeas,
      // With nothing real left, the title was made up as well.
      ...(kept ? {} : { title: "" }),
      complete: r["complete"] === true && kept > 0 && dropped === 0 && fromCover === 0,
    },
    kept,
    dropped,
  };
}

/* ── Totals and wording ────────────────────────────────────────────── */

const KEYS = ["calories", "protein", "carbs", "fat"] as const;

export function importTotals(foods: readonly Pick<ImportFood, "nutrition">[]): Nutrition {
  return Object.fromEntries(KEYS.map((k) => {
    const known = foods.filter((f) => f.nutrition[k] != null);
    return [k, known.length ? Math.round(known.reduce((n, f) => n + (f.nutrition[k] ?? 0), 0)) : null];
  })) as Nutrition;
}

/** "Meal 1" to "Meal 5" follow the day in order: breakfast, lunch, snack, dinner, evening. */
const NUMBERED_MEAL = ["🍳", "🥗", "🍎", "🍽️", "🥛"];

export function sectionEmoji(section: string | null | undefined): string {
  const s = (section ?? "").toLowerCase();
  const numbered = s.match(/^meal\s*#?\s*(\d+)\b/);
  if (numbered) return NUMBERED_MEAL[Number(numbered[1]) - 1] ?? "🍴";
  if (/breakfast|morning/.test(s)) return "🍳";
  if (/lunch/.test(s)) return "🥗";
  if (/dinner|supper|evening/.test(s)) return "🍽️";
  if (/snack/.test(s)) return "🍎";
  if (/dessert|sweet/.test(s)) return "🍓";
  if (/shake|smoothie|drink|pre|post/.test(s)) return "🥤";
  return "🍴";
}

export type FoodSection<F> = { section: string | null; emoji: string; foods: F[]; calories: number | null };

/**
 * Foods grouped under their section label, in the order sections first appear.
 * Foods without a label keep their own unnamed group. One unnamed group means
 * "no sections": callers show a plain list.
 */
export function foodSections<F extends { section?: string | undefined }>(foods: readonly F[], caloriesOf: (f: F) => number | null): FoodSection<F>[] {
  const out: FoodSection<F>[] = [];
  for (const f of foods) {
    const name = f.section?.trim() || null;
    let group = out.find((g) => g.section === name);
    if (!group) {
      group = { section: name, emoji: sectionEmoji(name), foods: [], calories: null };
      out.push(group);
    }
    group.foods.push(f);
    const cal = caloriesOf(f);
    if (cal != null) group.calories = Math.round((group.calories ?? 0) + cal);
  }
  return out;
}
export const hasSections = (groups: readonly { section: string | null }[]) => groups.some((g) => g.section !== null);

export const importFoodSections = (foods: readonly ImportFood[]) => foodSections(foods, (f) => f.nutrition.calories);
/** A full day of eating: two or more labelled parts of a day. The parts of one recipe are not a day. */
export function isFullDay(result: Pick<ImportResult, "kind" | "foods" | "recipeParts" | "mealIdeas">): boolean {
  return result.kind === "meal" && !isMealIdeas(result) && !result.recipeParts && importFoodSections(result.foods).filter((g) => g.section !== null).length >= 2;
}
/** Sections of a saved meal; calories are per 100 g there, so they scale by weight. */
export const mealFoodSections = (foods: readonly MealFood[]) =>
  foodSections(foods, (f) => (f.nutrition?.calories != null && f.grams > 0 ? (f.nutrition.calories * f.grams) / 100 : null));

const UNIT_PLURAL: Record<string, string> = { cup: "cups", scoop: "scoops", piece: "pieces", serving: "servings", slice: "slices" };
const FRACTIONS: [number, string][] = [[0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"]];
/** "½ cup", "1½ cups", "2 tbsp", "200 g": household amounts read as fractions, weights and volumes stay numbers. */
export function importFoodAmount(f: Pick<ImportFood, "amount" | "unit"> & { name?: string }): string {
  const n = round1(f.amount);
  const whole = Math.floor(f.amount);
  const fraction = f.unit === "g" || f.unit === "ml" ? undefined : FRACTIONS.find(([v]) => Math.abs(f.amount - whole - v) < 0.04)?.[1];
  const shown = fraction ? `${whole || ""}${fraction}` : String(n);
  const unit = shownUnit(f.unit, f.name);
  return `${shown} ${n <= 1 ? unit : UNIT_PLURAL[unit] ?? unit}`;
}

/* ── Nutrition from the food database ──────────────────────────────── */

const OZ = 28.349523125;
const UNIT_WORDS: Record<string, RegExp> = {
  cup: /^cups?\b/, tbsp: /^(tbsp|tablespoons?)\b/, tsp: /^(tsp|teaspoons?)\b/, slice: /^slices?\b/, scoop: /^scoops?\b/, piece: /^(piece|whole|each)s?\b/,
};
/** Rough weights for when neither the reel nor the food database says (a scoop is a protein powder scoop). */
const ROUGH_GRAMS: Record<string, number> = { ml: 1, cup: 240, tbsp: 15, tsp: 5, scoop: 30 };

/**
 * Weight of the whole amount, worked out the same way every time: grams and
 * ounces are plain maths, then the matched food's own portion for that unit
 * ("cup", "tbsp"), then the weight read from the reel, then a rough weight for the unit.
 */
export function importFoodGrams(f: Pick<ImportFood, "amount" | "unit" | "grams">, portions: readonly Portion[] = []): number | null {
  if (f.unit === "g") return round1(f.amount);
  if (f.unit === "oz") return round1(f.amount * OZ);
  const word = UNIT_WORDS[f.unit];
  const portion = word ? portions.find((p) => p.grams > 0 && word.test(p.unit.toLowerCase().trim())) : undefined;
  if (portion) return round1(f.amount * portion.grams);
  if (f.grams && f.grams > 0) return round1(f.grams);
  const rough = ROUGH_GRAMS[f.unit];
  return rough ? round1(f.amount * rough) : null;
}

/**
 * The food database entry to take numbers from: a generic (unbranded) result
 * with calories that really is this food. The list arrives ranked the way the
 * meal builder shows it, and that order stays, except that an entry with added
 * fat waits behind one without. A deep-fried or coated entry is taken only
 * when the reel asks for one.
 */
export function pickLookupFood(query: string, foods: readonly Food[], needs: LookupNeeds = NO_NEEDS, strict = false): Food | null {
  const usable = foods.filter((f) => {
    if (f.yours || f.name.includes(" · ") || f.nutrition?.calories == null) return false;
    const rel = foodRelevance(f.name, query);
    if (!rel.match || (strict && rel.score >= 20) || meetsLookupNeeds(f.name, needs) === "no") return false;
    return entryIsThatFood(f.name, query) && (needs.fried === true || !entryIsFriedOrCoated(f.name));
  });
  const plainFirst = (list: Food[]) => (needs.addedFat ? list[0] : list.find((f) => !entryHasAddedFat(f.name)) ?? list[0]) ?? null;
  // An entry that says the state outright comes before one that says nothing; the stricter pass takes only the first kind.
  return plainFirst(usable.filter((f) => meetsLookupNeeds(f.name, needs) === "yes")) ?? (strict && needs.state ? null : plainFirst(usable));
}

/** Food groups and parent words USDA puts in front of the food itself ("Crustaceans, shrimp", "Spices, cumin seed", "Squash, summer, zucchini"). */
const GROUP_WORDS = new Set(foodWords(
  "crustacean mollusk shellfish fish finfish poultry chicken turkey beef pork lamb veal game meat cereal grain pasta fruit vegetable nut seed legume bean beverage cheese sauce spice herb bread snack soup salad sweetener candy dairy egg alcoholic product squash lettuce onion pepper cabbage mushroom",
));
/** Never a food group: an entry that starts with one of these is that oil or fat, whatever else its name lists. */
const FAT_WORDS = new Set(["oil", "shortening", "lard", "tallow", "margarine", "butter", "ghee", "fat", "dressing", "mayonnaise"]);
const LINK_WORDS = new Set(["and", "or", "of", "with", "in", "the", "a"]);

/**
 * The first comma part of an entry's name says what it is. It must share a
 * word with the query, unless it is only a food group. An oil or fat there
 * ("Oil, corn", "Peanut butter") must be asked for by that word.
 */
function entryIsThatFood(entryName: string, query: string): boolean {
  const asked = new Set(foodWords(query));
  const head = foodWords(entryName.replace(/\s*\(includes [^)]*\)/gi, "").split(",")[0] ?? "").filter((w) => !LINK_WORDS.has(w));
  if (!head.length) return true;
  const fats = [head[0], head[head.length - 1]].filter((w): w is string => !!w && FAT_WORDS.has(w));
  if (fats.length && !fats.some((w) => asked.has(w))) return false;
  return head.some((w) => asked.has(w)) || head.every((w) => GROUP_WORDS.has(w));
}

/** Cooking in a pan or air fryer is not the deep-fried, coated food. */
const PAN_COOKED = /\b(?:stir|pan|air)[- ]?(?:fried|fry|frying|seared)\b/g;
const FRIED_ENTRY = /\b(?:fried|breaded|battered|coated|tempura|nuggets?|sticks)\b/;
const FRIED_ASKED = /\b(?:fried|fries|breaded|battered|coated|tempura|nuggets?|sticks)\b/;
function entryIsFriedOrCoated(entryName: string): boolean {
  const name = entryName.toLowerCase().replace(PAN_COOKED, " ").replace(/\b(?:not (?:breaded|battered|coated)|(?:without|no) (?:breading|batter|coating))\b/g, " ");
  return FRIED_ENTRY.test(name);
}

const ADDED_FAT_ENTRY = /\bfat added\b|\bwith (?:added )?(?:butter|margarine|oil|fat)\b/;
const ADDED_FAT_ASKED = /\b(?:butter|buttered|buttery|margarine|oil|ghee|(?:added|with) fat|fat added)\b/;
function entryHasAddedFat(entryName: string): boolean {
  return ADDED_FAT_ENTRY.test(entryName.toLowerCase().replace(/\b(?:no (?:added )?fat added|fat not added|without (?:added )?fat)\b/g, " "));
}

/**
 * What the reel's wording demands of the food database entry: raw or cooked,
 * and words like "sugar free" that change the numbers. `fried` is set when the
 * reel asks for the deep-fried or coated food, `addedFat` when it mentions the
 * butter or oil; both keys are left out otherwise.
 */
export type LookupNeeds = { state: "raw" | "cooked" | null; modifiers: string[]; fried?: true; addedFat?: true };
const NO_NEEDS: LookupNeeds = { state: null, modifiers: [] };

const RAW_WORDS = /\b(?:raw|uncooked)\b/;
const COOKED_WORDS = /\b(?:cooked|grilled|roasted|baked|fried|boiled|steamed|broiled|braised|poached|stewed|seared|sauteed|rotisserie)\b/;
/** Each modifier: how a reel words it, and how a food database entry may word the same thing. */
const MODIFIERS: { key: string; asked: RegExp; entry: RegExp }[] = [
  { key: "sugar free", asked: /\b(?:sugar[- ]?free|zero[- ]sugar|no[- ]sugar|0 sugar)\b/, entry: /\b(?:sugar[- ]?free|zero[- ]sugar|no sugar|without (?:added )?sugar|low[- ]calorie|reduced[- ]calorie|diet|dietetic)\b/ },
  { key: "unsweetened", asked: /\b(?:unsweetened|no added sugar)\b/, entry: /\b(?:unsweetened|not sweetened|without (?:added )?sugar|no (?:added )?sugar|no sugar added)\b/ },
  { key: "fat free", asked: /\b(?:fat[- ]free|non[- ]?fat|0% fat|skim)\b/, entry: /\b(?:fat[- ]free|non[- ]?fat|skim|without fat)\b|\b0%/ },
  { key: "low fat", asked: /\blow[- ]?fat\b/, entry: /\b(?:low[- ]?fat|reduced[- ]?fat|light|lite|part[- ]skim)\b|\b[12]%/ },
  { key: "reduced fat", asked: /\b(?:reduced|lower|less)[- ]fat\b/, entry: /\b(?:reduced[- ]?fat|low[- ]?fat|light|lite|part[- ]skim)\b|\b[12]%/ },
  // "Light brown sugar", "light olive oil" and "light tuna" are names, not a lighter version.
  { key: "light", asked: /\b(?:light|lite)\b(?! (?:brown|olive|soy|corn|tuna|meat|rum|muscovado|tasting|red|kidney))/, entry: /\b(?:light|lite|reduced[- ]?(?:fat|calorie)|low[- ]?(?:fat|calorie)|diet)\b/ },
];
const plainWords = (texts: readonly (string | null | undefined)[]) => texts.map((t) => (t ?? "").toLowerCase().replace(/é/g, "e")).join(" | ");

/** Read from the food's own name and its lookup term. "Raw" wins over a cooking word in the same name ("raw chicken for the grilled bowls"). */
export function lookupNeeds(...texts: (string | null | undefined)[]): LookupNeeds {
  const s = plainWords(texts);
  return {
    state: RAW_WORDS.test(s) ? "raw" : COOKED_WORDS.test(s) ? "cooked" : null,
    modifiers: MODIFIERS.filter((m) => m.asked.test(s)).map((m) => m.key),
    // "Stir-fried" is cooked, but it does not ask for the fried entry.
    ...(FRIED_ASKED.test(s.replace(PAN_COOKED, " ")) ? { fried: true as const } : {}),
    ...(ADDED_FAT_ASKED.test(s) ? { addedFat: true as const } : {}),
  };
}

/** Whether a food database entry is raw, cooked or says neither. */
function entryState(name: string): "raw" | "cooked" | null {
  const d = name.toLowerCase().replace(/\bfrom raw\b/g, "");
  if (/\b(?:cooked|roasted|baked|fried|grilled|broiled|boiled|steamed|braised|stewed|poached|toasted|microwaved|sauteed|rotisserie|heated|dry heat)\b/.test(d)) return "cooked";
  return /\b(?:raw|uncooked|dry|unprepared)\b/.test(d) ? "raw" : null;
}

/**
 * "no": the entry is the wrong food (cooked when raw was asked, or the
 * regular version when "sugar free" was asked). "yes": it says what was
 * asked. "maybe": the state was asked and the entry does not say either way.
 */
export function meetsLookupNeeds(entryName: string, needs: LookupNeeds): "yes" | "maybe" | "no" {
  const name = entryName.toLowerCase();
  if (needs.modifiers.some((key) => !MODIFIERS.find((m) => m.key === key)?.entry.test(name))) return "no";
  if (!needs.state) return "yes";
  const state = entryState(name);
  return state === needs.state ? "yes" : state ? "no" : "maybe";
}

/**
 * The searches to try for one food, in order. Without needs it is the term
 * alone, as before. With needs, the term without its state and modifier words
 * is tried too (the entry may word them differently), and "raw" is asked for
 * outright when the plain search shows no raw entry.
 */
export function lookupQueries(term: string, needs: LookupNeeds): string[] {
  const t = term.toLowerCase().trim();
  if (!needs.state && !needs.modifiers.length) return t ? [t] : [];
  let bare = ` ${t.replace(/é/g, "e")} `.replace(RAW_WORDS, " ").replace(COOKED_WORDS, " ");
  if (needs.state === "raw") bare = bare.replace(/\bdry\b/, " ");
  for (const m of MODIFIERS) if (needs.modifiers.includes(m.key)) bare = bare.replace(m.asked, " ");
  bare = bare.replace(/\s+/g, " ").trim();
  // With a state, the plain food is searched first: that list is ranked the way the meal builder shows it, and the entry in the right state is picked from it.
  const list = needs.state === "raw" ? [bare, bare ? `${bare} raw` : ""] : needs.state ? [bare, t] : [t, bare];
  return [...new Set(list.filter(Boolean))];
}

/** True when our calories for one serving are more than a quarter away from what the creator states. */
export function farFromCreator(foods: readonly Pick<ImportFood, "nutrition">[], servings: number, creatorCalories: number | null | undefined): boolean {
  const ours = importTotals(foods).calories;
  if (!creatorCalories || ours == null) return false;
  return Math.abs(ours / Math.max(1, servings) - creatorCalories) / creatorCalories > 0.25;
}

/** Where the foods with the most calories sit in the list, biggest first. */
export function largestContributors(foods: readonly Pick<ImportFood, "nutrition">[], count = 3): number[] {
  return foods.map((f, i) => ({ i, cal: f.nutrition.calories ?? 0 })).filter((x) => x.cal > 0).sort((a, b) => b.cal - a.cal || a.i - b.i).slice(0, count).map((x) => x.i);
}

/** A food with its numbers computed from a food database entry and its weight. Without a weight there is nothing to compute, so the food stays as it is. */
export function withLookupNutrition(f: ImportFood, match: Food): ImportFood | null {
  const grams = importFoodGrams(f, match.portions);
  if (!grams || !match.nutrition) return null;
  const { estimated: _estimated, ...rest } = f;
  return { ...rest, grams, nutrition: foodNutrition(match.nutrition, grams) };
}

export function importSetCount(exercises: readonly Pick<ImportExercise, "sets">[]): number {
  return exercises.reduce((n, e) => n + e.sets, 0);
}
export function importWorkoutStats(exercises: readonly Pick<ImportExercise, "sets" | "reps" | "restSeconds" | "circuit">[]) {
  return { exercises: exercises.length, sets: importSetCount(exercises), minutes: workoutMinutes(exercises) };
}
/** "4 sets × 10–12" */
export function importDose(e: Pick<ImportExercise, "sets" | "reps" | "circuit">): string {
  if (e.circuit) return [roundDose(e), count(e.sets, "round")].filter(Boolean).join(" · ");
  return `${e.sets} ${e.sets === 1 ? "set" : "sets"}${e.reps ? ` × ${e.reps}` : ""}`;
}
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Under 18: no calorie or macro numbers anywhere. */
export function importForViewer(result: ImportResult, under18: boolean): ImportResult {
  if (!under18) return result;
  const none = { calories: null, protein: null, carbs: null, fat: null };
  if (isMealIdeas(result)) return mapIdeaFoods(result, (f) => ({ ...f, nutrition: none }));
  const { creatorPerServing: _creator, ...rest } = result;
  return { ...rest, foods: result.foods.map((f) => ({ ...f, nutrition: { calories: null, protein: null, carbs: null, fat: null } })) };
}
/** Stat tiles and section calories show only when there is at least one number (never for under 18). */
export function showImportNutrition(result: ImportResult): boolean {
  const foods = isMealIdeas(result) ? result.mealIdeas.flatMap((i) => i.foods) : result.foods;
  return result.kind === "meal" && Object.values(importTotals(foods)).some((v) => v !== null);
}

/** Public page line: "Full day · 2,160 cal · 177 g protein" or "6 exercises · 20 sets". */
export function importSummaryLine(result: ImportResult): string {
  if (isMultiDay(result)) return `${count(result.days.length, "workout")} · ${count(result.exercises.length, "exercise")}`;
  if (result.kind === "workout") return `${count(result.exercises.length, "exercise")} · ${workText(result.exercises, importSetCount(result.exercises))}`;
  if (isMealIdeas(result)) return count(result.mealIdeas.length, "meal idea");
  const t = importTotals(result.foods);
  const fullDay = isFullDay(result);
  return [
    fullDay ? "Full day" : count(result.foods.length, "food"),
    t.calories != null ? `${t.calories.toLocaleString("en-US")} cal` : null,
    t.protein != null ? `${t.protein.toLocaleString("en-US")} g protein` : null,
  ].filter(Boolean).join(" · ");
}

export type RevealRow =
  | { type: "section"; emoji: string; title: string; subtitle: string }
  | { type: "day"; title: string; subtitle: string; name: string; image: string | null; primary: string[] }
  | { type: "exercise"; name: string; subtitle: string; image: string | null; primary: string[] };

/** One line per part of an import (exercise, day, food, part of a day, meal idea); the "Almost there" sheet lists them. */
export function revealRows(result: ImportResult): RevealRow[] {
  if (isMultiDay(result)) {
    return result.days.map((d) => {
      const first = d.exercises[0];
      return { type: "day", title: dayLabel(d), subtitle: d.exercises.map((e) => e.name).join(", "), name: first?.name ?? d.title, image: first?.image ?? null, primary: first?.primary ?? [] };
    });
  }
  if (result.kind === "workout") return result.exercises.map((e) => ({ type: "exercise", name: e.name, subtitle: importDose(e), image: e.image, primary: e.primary }));
  if (result.kind !== "meal") return [];
  if (isMealIdeas(result)) return result.mealIdeas.map((i) => ({ type: "section", emoji: i.emoji, title: i.title, subtitle: i.foods.map((f) => f.name).join(", ") }));
  const groups = importFoodSections(result.foods);
  if (!hasSections(groups)) return result.foods.map((f) => ({ type: "section", emoji: "🍴", title: f.name, subtitle: importFoodAmount(f) }));
  return groups.map((g) => ({ type: "section", emoji: g.emoji, title: g.section ?? "Other", subtitle: g.foods.map((f) => f.name).join(", ") }));
}
export const UNWATCHED_COPY = {
  title: "We couldn't watch this reel",
  subtitle: "Add a few screenshots of the exercises or food and we'll take it from there.",
  slots: "Add screenshots",
} as const;
/** The "Almost there" sheet; for a reel that could not be watched and gave nothing real, the same sheet asks for screenshots and offers "Try again" (`retry`). */
export function needsHelpCopy(result: ImportResult): { title: string; subtitle: string; slots: string; found: string[]; retry: boolean } {
  if (isUnwatched(result)) return { ...UNWATCHED_COPY, found: [], retry: true };
  const workout = result.kind === "workout";
  const found = workout
    ? result.exercises.map((e) => `${e.name} · ${importDose(e)}`)
    : revealRows(result).map((r) => (r.type === "section" ? `${r.title} · ${r.subtitle}` : r.name));
  const ideas = isMealIdeas(result) ? result.mealIdeas.length : 0;
  const got = workout ? count(result.exercises.length, "exercise") : ideas ? count(ideas, "meal") : count(result.foods.length, "food");
  const missing = result.missing ? `${result.missing.replace(/[.!\s]+$/, "")}.` : workout ? "Some exercises are only shown on screen." : "The rest is only shown on screen.";
  return {
    title: "Almost there",
    retry: false,
    subtitle: `We found ${got}. ${missing.charAt(0).toUpperCase()}${missing.slice(1)}`,
    slots: workout ? "Add screenshots of the missing exercises" : ideas ? "Add screenshots of the missing meals" : "Add screenshots of the rest of the day",
    found,
  };
}

/** Wording around saving; `saved` is how many workouts (one per day) or meals (one per meal idea) the reel saves as. */
export function savedFromInstagram(kind: "workout" | "meal", saved = 1, servings = 1) {
  const workouts = saved;
  if (kind === "meal" && saved > 1) return { toast: `${saved} meals saved from Instagram`, tab: "meals" as const, button: `Save ${saved} meals`, note: `Saved to Meals on your profile as ${saved} meals.` };
  if (kind === "meal") return { toast: "Meal saved from Instagram", tab: "meals" as const, button: servings > 1 ? `Save meal · ${servings} servings` : "Save meal", note: "Saved to Meals on your profile, where you can edit it." };
  if (workouts > 1) return { toast: `${workouts} workouts saved from Instagram`, tab: "workouts" as const, button: `Save ${workouts} workouts`, note: `Saved to Workouts on your profile as ${workouts} workouts.` };
  return { toast: "Workout saved from Instagram", tab: "workouts" as const, button: "Save workout", note: "Saved to Workouts on your profile, where you can edit it." };
}

/** "@creator", the credit saved with the workout or meal. */
export function creatorCredit(username: string | null | undefined): string | null {
  const u = (username ?? "").replace(/^@+/, "").trim();
  return /^[A-Za-z0-9._]{1,30}$/.test(u) ? `@${u}` : null;
}

/**
 * How an imported food becomes one of the member's own foods: the amount and
 * unit from the reel stay as the portion, and the numbers are stored per 100 g
 * like every other food. Under 18 keeps no numbers.
 */
export function importedMealFood(f: ImportFood, ids: { key: string; foodId: string }, under18: boolean): { food: MealFood; per100: Nutrition } {
  const grams = f.grams && f.grams > 0 ? f.grams : 100;
  const per100 = Object.fromEntries(KEYS.map((k) => [k, under18 || f.nutrition[k] == null ? null : round1(((f.nutrition[k] ?? 0) * 100) / grams)])) as Nutrition;
  const perUnit = grams / f.amount;
  return {
    per100,
    food: {
      key: ids.key,
      foodId: ids.foodId,
      name: f.name,
      amount: f.amount,
      unit: f.unit,
      grams,
      note: "",
      portions: [{ unit: f.unit, grams: perUnit }],
      nutrition: per100,
      ...(f.section ? { section: f.section } : {}),
    },
  };
}
