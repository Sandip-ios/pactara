import { estimateMinutes, clampSets } from "./workout-builder";
import { foodRelevance } from "./food-search";
import { foodNutrition, type Food, type MealFood, type Nutrition, type Portion } from "./meals";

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
  exerciseId: string | null;
  image: string | null;
  primary: string[];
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
/**
 * How a result was made. Version 2: the model only names foods and amounts,
 * and the numbers come from the food database. Results saved before that
 * carry no version and are kept as they are.
 */
export const IMPORT_RESULT_VERSION = 2;
export type ImportResult = {
  /** Missing on results saved before versions existed. */
  version?: number;
  /** What the model was given: the video itself, or only caption, transcript and cover. */
  read?: "video" | "text";
  kind: ImportKind;
  title: string;
  complete: boolean;
  missing: string;
  muscles: string[];
  exercises: ImportExercise[];
  foods: ImportFood[];
};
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
  const exercises: ImportExercise[] = list(rec(r["workout"])["exercises"] ?? r["exercises"]).flatMap((e) => {
    const x = rec(e);
    const name = text(x["name"], 80);
    if (!name) return [];
    const notes = text(x["notes"], 120);
    return [{ name, sets: clampSets(Number(x["sets"]) || 3), reps: cleanImportReps(x["reps"]), ...(notes ? { notes } : {}), exerciseId: null, image: null, primary: [] }];
  }).slice(0, MAX_ITEMS);
  const foods: ImportFood[] = list(rec(r["meal"])["foods"] ?? r["foods"]).flatMap((f) => {
    const x = rec(f);
    const name = text(x["name"], 200);
    if (!name) return [];
    const unit = (FOOD_UNITS as readonly string[]).includes(String(x["unit"])) ? String(x["unit"]) : "serving";
    const amount = num(x["amount"]);
    const grams = num(x["grams"]);
    const section = cleanSection(x["section"]);
    const lookup = text(x["lookup"], 60);
    return [{
      name,
      amount: amount && amount > 0 ? round1(amount) : 1,
      unit,
      grams: grams && grams > 0 ? round1(grams) : unit === "g" && amount ? round1(amount) : null,
      ...(section ? { section } : {}),
      ...(lookup ? { lookup } : {}),
      nutrition: { calories: num(x["calories"]), protein: num(x["protein"]), carbs: num(x["carbs"]), fat: num(x["fat"]) },
    }];
  }).slice(0, MAX_ITEMS);
  const asked = r["kind"] === "workout" || r["kind"] === "meal" ? r["kind"] : "unclear";
  // The kind must have something behind it; otherwise there is nothing to save.
  const kind: ImportKind = asked === "workout" && exercises.length ? "workout" : asked === "meal" && foods.length ? "meal" : "unclear";
  const muscles = list(rec(r["workout"])["muscles"] ?? r["muscles"]).map((m) => text(m, 20)).filter(Boolean).slice(0, 4);
  return {
    kind,
    title: text(r["title"], 60) || (kind === "workout" ? "Imported workout" : kind === "meal" ? "Imported meal" : ""),
    complete: kind !== "unclear" && r["complete"] !== false,
    missing: text(r["missing"], 160),
    muscles: kind === "workout" ? muscles : [],
    exercises: kind === "workout" ? exercises : [],
    foods: kind === "meal" ? foods : [],
  };
}

/* ── Exercise matching ─────────────────────────────────────────────── */

const ALIAS: Record<string, string> = {
  db: "dumbbell", dumbell: "dumbbell", dumbbells: "dumbbell", bb: "barbell", kb: "kettlebell", kettlebells: "kettlebell",
  pulldown: "pull down", pulldowns: "pull down", pushup: "push up", pushups: "push up", pullup: "pull up", pullups: "pull up",
  chinup: "chin up", chinups: "chin up", situp: "sit up", situps: "sit up", stepup: "step up", stepups: "step up",
  rdl: "romanian deadlift", ohp: "overhead press", deadlifts: "deadlift", flyes: "fly", flye: "fly", flies: "fly",
  "bodyweight": "", "bw": "", "weighted": "",
};
const FILLER = new Set(["the", "a", "an", "with", "on", "to", "and", "of", "for", "exercise", "variation"]);

/** Lower-case words with plurals, punctuation and common gym shorthand ironed out. */
export function exerciseWords(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .flatMap((w) => (w in ALIAS ? (ALIAS[w] ?? "").split(" ") : [w]))
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .filter((w) => w && !FILLER.has(w));
}

/**
 * Best library exercise for a name from a reel. Exact (after ironing out)
 * wins; otherwise the closest by shared words, and only when most words
 * agree, so "Cable row" never becomes "Cable crunch".
 */
export function matchExercise<T extends { id: string; name: string }>(name: string, library: readonly T[]): T | null {
  const want = exerciseWords(name);
  if (!want.length) return null;
  const key = want.join(" ");
  let best: T | null = null;
  let bestScore = 0;
  for (const ex of library) {
    const have = exerciseWords(ex.name);
    if (!have.length) continue;
    if (have.join(" ") === key) return ex;
    const shared = want.filter((w) => have.includes(w)).length;
    if (!shared) continue;
    // The movement itself is usually the last word ("row", "press", "curl").
    const lastAgrees = have.includes(want[want.length - 1] ?? "");
    const score = shared / new Set([...want, ...have]).size + (lastAgrees ? 0.1 : -0.2);
    if (score > bestScore || (score === bestScore && best && ex.name.length < best.name.length)) {
      best = ex;
      bestScore = score;
    }
  }
  return bestScore >= 0.6 ? best : null;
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
/** Sections of a saved meal; calories are per 100 g there, so they scale by weight. */
export const mealFoodSections = (foods: readonly MealFood[]) =>
  foodSections(foods, (f) => (f.nutrition?.calories != null && f.grams > 0 ? (f.nutrition.calories * f.grams) / 100 : null));

const UNIT_PLURAL: Record<string, string> = { cup: "cups", scoop: "scoops", piece: "pieces", serving: "servings", slice: "slices" };
const FRACTIONS: [number, string][] = [[0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"]];
/** "½ cup", "1½ cups", "2 tbsp", "200 g": household amounts read as fractions, weights and volumes stay numbers. */
export function importFoodAmount(f: Pick<ImportFood, "amount" | "unit">): string {
  const n = round1(f.amount);
  const whole = Math.floor(f.amount);
  const fraction = f.unit === "g" || f.unit === "ml" ? undefined : FRACTIONS.find(([v]) => Math.abs(f.amount - whole - v) < 0.04)?.[1];
  const shown = fraction ? `${whole || ""}${fraction}` : String(n);
  return `${shown} ${n <= 1 ? f.unit : UNIT_PLURAL[f.unit] ?? f.unit}`;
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

/** The food database entry to take numbers from: the first generic (unbranded) result with calories that really is this food. The list arrives ranked the way the meal builder shows it. */
export function pickLookupFood(query: string, foods: readonly Food[]): Food | null {
  return foods.find((f) => !f.yours && !f.name.includes(" · ") && f.nutrition?.calories != null && foodRelevance(f.name, query).match) ?? null;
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
export function importWorkoutStats(exercises: readonly Pick<ImportExercise, "sets">[]) {
  const sets = importSetCount(exercises);
  return { exercises: exercises.length, sets, minutes: estimateMinutes(sets) };
}
/** "4 sets × 10–12" */
export function importDose(e: Pick<ImportExercise, "sets" | "reps">): string {
  return `${e.sets} ${e.sets === 1 ? "set" : "sets"}${e.reps ? ` × ${e.reps}` : ""}`;
}
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Under 18: no calorie or macro numbers anywhere. */
export function importForViewer(result: ImportResult, under18: boolean): ImportResult {
  if (!under18) return result;
  return { ...result, foods: result.foods.map((f) => ({ ...f, nutrition: { calories: null, protein: null, carbs: null, fat: null } })) };
}
/** Stat tiles and section calories show only when there is at least one number (never for under 18). */
export function showImportNutrition(result: ImportResult): boolean {
  return result.kind === "meal" && Object.values(importTotals(result.foods)).some((v) => v !== null);
}

/** Public page line: "Full day · 2,160 cal · 177 g protein" or "6 exercises · 20 sets". */
export function importSummaryLine(result: ImportResult): string {
  if (result.kind === "workout") return `${count(result.exercises.length, "exercise")} · ${count(importSetCount(result.exercises), "set")}`;
  const t = importTotals(result.foods);
  const fullDay = importFoodSections(result.foods).filter((g) => g.section !== null).length >= 2;
  return [
    fullDay ? "Full day" : count(result.foods.length, "food"),
    t.calories != null ? `${t.calories.toLocaleString("en-US")} cal` : null,
    t.protein != null ? `${t.protein.toLocaleString("en-US")} g protein` : null,
  ].filter(Boolean).join(" · ");
}

export type RevealRow =
  | { type: "section"; emoji: string; title: string; subtitle: string }
  | { type: "exercise"; name: string; subtitle: string; image: string | null; primary: string[] };

/** The rows the Importing screen reveals one by one. */
export function revealRows(result: ImportResult): RevealRow[] {
  if (result.kind === "workout") return result.exercises.map((e) => ({ type: "exercise", name: e.name, subtitle: importDose(e), image: e.image, primary: e.primary }));
  if (result.kind !== "meal") return [];
  const groups = importFoodSections(result.foods);
  if (!hasSections(groups)) return result.foods.map((f) => ({ type: "section", emoji: "🍴", title: f.name, subtitle: importFoodAmount(f) }));
  return groups.map((g) => ({ type: "section", emoji: g.emoji, title: g.section ?? "Other", subtitle: g.foods.map((f) => f.name).join(", ") }));
}
/** "Found 3 foods so far" / "Found 1 exercise so far", counting what the shown rows hold. */
export function foundSoFar(result: ImportResult | null, shownRows: number): string {
  if (!result || result.kind === "unclear") return "This takes about a minute";
  if (result.kind === "workout") return `Found ${count(Math.min(shownRows, result.exercises.length), "exercise")} so far`;
  const groups = importFoodSections(result.foods);
  const foods = hasSections(groups) ? groups.slice(0, shownRows).reduce((n, g) => n + g.foods.length, 0) : Math.min(shownRows, result.foods.length);
  return `Found ${count(foods, "food")} so far`;
}

/** The "Almost there" sheet. */
export function needsHelpCopy(result: ImportResult): { subtitle: string; slots: string; found: string[] } {
  const workout = result.kind === "workout";
  const found = workout
    ? result.exercises.map((e) => `${e.name} · ${importDose(e)}`)
    : revealRows(result).map((r) => (r.type === "section" ? `${r.title} · ${r.subtitle}` : r.name));
  const got = workout ? count(result.exercises.length, "exercise") : count(result.foods.length, "food");
  const missing = result.missing ? `${result.missing.replace(/[.!\s]+$/, "")}.` : workout ? "Some exercises are only shown on screen." : "The rest is only shown on screen.";
  return {
    subtitle: `We found ${got}. ${missing.charAt(0).toUpperCase()}${missing.slice(1)}`,
    slots: workout ? "Add screenshots of the missing exercises" : "Add screenshots of the rest of the day",
    found,
  };
}

export function savedFromInstagram(kind: "workout" | "meal") {
  return kind === "meal"
    ? { toast: "Meal saved from Instagram", tab: "meals" as const, button: "Save meal", note: "Saved to Meals on your profile, where you can edit it." }
    : { toast: "Workout saved from Instagram", tab: "workouts" as const, button: "Save workout", note: "Saved to Workouts on your profile, where you can edit it." };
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
