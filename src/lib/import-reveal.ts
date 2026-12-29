/**
 * Import from Instagram: what the dark scanning screen shows, as pure rules.
 * The waiting text, the cover's shape, the results (big numbers, macros,
 * rows and the "+ N more" line per kind of import) and each error's buttons.
 * No numbers are made up here: a number that is missing is left out, and a
 * member under 18 arrives with none (they are stripped on the server).
 */
import { IMPORT_LIMITED } from "./import-rate-limit";
import { roundDose, wholeCircuitRounds, workText } from "./workout-circuit";
import {
  ideaChips,
  importFoodAmount,
  importFoodSections,
  importServings,
  importSetCount,
  importTotals,
  isFullDay,
  isMealIdeas,
  isMultiDay,
  scaleImportResult,
  type ImportExercise,
  type ImportFood,
  type ImportResult,
} from "./instagram-import";

/* ── Waiting ───────────────────────────────────────────────────────── */

export const WAITING = {
  getting: { heading: "Getting the reel", line: "This can take up to a minute" },
  slow: { heading: "Still getting the reel", line: "Next, we'll find the workout or meal in it" },
  got: { heading: "Got the reel", line: "Now let's see what's in it" },
  watching: { heading: "Watching it for you", line: "Finding the workout or meal in it" },
  still: { heading: "Still watching", line: "Longer reels take a bit more" },
} as const;
export type WaitingStep = keyof typeof WAITING;

/** Without a cover, "Still getting the reel" takes over this long after the import started. */
export const SLOW_REEL_MS = 10_000;
/** How long "Got the reel" stays, and when "Still watching" takes over (counted from when the import started, which is when the screen opened). */
export const GOT_REEL_MS = 2000;
export const STILL_WATCHING_MS = 20_000;
/** A reel that is already cached still shows its cover and beam this long before the results. */
export const MIN_COVER_MS = 1500;
/** The placeholder reel frame waits this long, so a stored reel whose cover arrives at once never flashes it. */
export const FRAME_DELAY_MS = 400;
/** How long a portrait cover takes to grow from the frame to the full screen; shorter than MIN_COVER_MS, so the results never start before it has finished. */
export const COVER_OPEN_MS = 800;

export type WaitingClock = { startedAt: number; coverAt: number | null; now: number };

/**
 * Which waiting text shows: `startedAt` is when the import started (the screen
 * opened), `coverAt` when the cover arrived (null until then). A cover that is
 * late shows "Getting the reel" for 10 seconds and "Still getting the reel" from then
 * on, however long it takes, and still gets its "Got the reel" moment.
 */
export function waitingStep(at: WaitingClock): WaitingStep {
  if (at.coverAt === null) return at.now - at.startedAt >= SLOW_REEL_MS ? "slow" : "getting";
  if (at.now - at.coverAt < GOT_REEL_MS) return "got";
  if (at.now - at.startedAt >= STILL_WATCHING_MS) return "still";
  return "watching";
}

/** When the waiting text changes next, in ms from `now`; null when it will not change again. */
export function nextWaitingChange(at: WaitingClock): number | null {
  const step = waitingStep(at);
  if (step === "slow" || step === "still") return null;
  if (step === "getting") return at.startedAt + SLOW_REEL_MS - at.now;
  if (step === "got") return (at.coverAt ?? at.now) + GOT_REEL_MS - at.now;
  return at.startedAt + STILL_WATCHING_MS - at.now;
}

/**
 * How the cover sits on the screen. A portrait picture fills it; one that is
 * not portrait (width / height above 0.8) is shown full width at its own
 * shape; a portrait one narrower than 500px is shown small and centred. The
 * last two sit over a blurred copy. Never stretched.
 */
export type CoverShape = "full" | "wide" | "small";
export function coverShape(width: number, height: number): CoverShape {
  if (!(width > 0) || !(height > 0)) return "full";
  if (width / height > 0.8) return "wide";
  return width < 500 ? "small" : "full";
}

/* ── Results ───────────────────────────────────────────────────────── */

export type RevealNumber = { value: number; label: string };
export type RevealThumb = Pick<ImportExercise, "name" | "image" | "primary">;
export type RevealRow =
  /** One exercise with its dose, "3 × 10". */
  | ({ type: "exercise"; value: string } & RevealThumb)
  /** One food with its amount. */
  | { type: "food"; emoji: string; name: string; value: string }
  /** Two lines: a part of a full day, or one meal idea. `value` and `under` are left out when there is no number. */
  | { type: "meal"; emoji: string; name: string; detail: string; value: string | null; under: string | null }
  /** One day of a workout split into days: up to 4 exercise pictures and how many more there are. */
  | { type: "day"; dayNumber: number; name: string; detail: string; thumbs: RevealThumb[]; more: number };
type Unit = "exercise" | "food" | "meal" | "day";
export type Reveal = {
  title: string;
  /** The big numbers, one or two. */
  numbers: RevealNumber[];
  /** Protein, Carbs, Fat in grams; only the ones that are known. */
  macros: RevealNumber[];
  rows: RevealRow[];
  /** What a row is, for "+ 4 more exercises". */
  unit: Unit;
};

const count = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
const word = (n: number, w: string) => (n === 1 ? w : `${w}s`);
export const DAY_THUMBS = 4;

/** "3 × 10", or "3 sets" when the reel gave no reps. */
export function revealDose(e: Pick<ImportExercise, "sets" | "reps" | "circuit">, whole = false): string {
  // One circuit: what a round asks for, because the big number says how many rounds.
  if (e.circuit && whole) return roundDose(e) || count(e.sets, "round");
  if (e.circuit && !e.reps) return count(e.sets, "round");
  return e.reps ? `${e.sets} × ${e.reps}` : count(e.sets, "set");
}

function mealNumbers(result: ImportResult, calorieLabel: string, foods: number): Pick<Reveal, "numbers" | "macros"> {
  const t = importTotals(result.foods);
  // No calories to show (always the case under 18): the foods are counted instead, and no macros.
  if (t.calories === null) return { numbers: [{ value: foods, label: word(foods, "food") }], macros: [] };
  const macros = ([["Protein", t.protein], ["Carbs", t.carbs], ["Fat", t.fat]] as const).flatMap(([label, value]) => (value === null ? [] : [{ value, label }]));
  return { numbers: [{ value: t.calories, label: calorieLabel }], macros };
}

type DisplayFood = Pick<ImportFood, "name" | "amount" | "unit">;

function isSeasoning(food: DisplayFood): boolean {
  const unit = food.unit.trim().toLowerCase().replace(/\.$/, "");
  if (/^(tsp|teaspoons?|pinches|pinch)$/.test(unit)) return true;
  const name = food.name.toLowerCase().replace(/[-_]/g, " ")
    .replace(/\([^)]*\)/g, "").split(",")[0]!.trim()
    .replace(/(?:\s+\b(?:to taste|chopped|dried|fresh|ground|leaves|optional)\b)+\s*$/g, "").trim();
  // These are foods, not seasoning powder or ground pepper.
  if (/\b(?:no salt|low salt|unsalted)\b/.test(name)
    || /\b(?:rice powder|(?:protein|whey) powder|(?:green|yellow|orange|sweet|bell|red) peppers?|peppers|salted peanuts|salted butter)$/.test(name)) return false;
  return /\b(?:garlic powder|onion powder|paprika|cumin|coriander|turmeric|cinnamon|nutmeg|cloves|allspice|cardamom|ginger powder|ground ginger|cayenne|chili powder|chilli powder|chili flakes|chilli flakes|red pepper flakes|italian herbs|italian seasoning|herbs|spices|spice blends?|seasoning|parsley|basil|oregano|thyme|rosemary|sage|dill|cilantro|mint|bay(?: leaves)?|salt|pepper|baking powder|baking soda|extracts?)$/.test(name)
    || /^(?:plain |filtered |tap |cold |warm |hot |boiling )?water$/.test(name.trim());
}

/** Rough weights are only a display sort key, never nutrition or saved amounts. */
function displayWeight(food: DisplayFood): number | null {
  if (!Number.isFinite(food.amount) || food.amount <= 0) return null;
  const unit = food.unit.trim().toLowerCase().replace(/\.$/, "");
  const factors: Record<string, number> = {
    g: 1, gram: 1, grams: 1, ml: 1, milliliter: 1, milliliters: 1,
    oz: 28.35, ounce: 28.35, ounces: 28.35,
    lb: 453.6, lbs: 453.6, pound: 453.6, pounds: 453.6,
    kg: 1000, kilogram: 1000, kilograms: 1000,
    cup: 240, cups: 240, tbsp: 15, tablespoon: 15, tablespoons: 15,
    scoop: 30, scoops: 30, piece: 100, pieces: 100, each: 100,
  };
  const factor = factors[unit];
  return factor === undefined ? null : food.amount * factor;
}

/** Main foods by approximate amount, then seasonings in recipe order. Input stays untouched. */
export function foodsInDisplayOrder<T extends DisplayFood>(foods: readonly T[]): T[] {
  return foods.map((food, index) => ({ food, index, seasoning: isSeasoning(food), weight: displayWeight(food) }))
    .sort((a, b) => {
      if (a.seasoning !== b.seasoning) return a.seasoning ? 1 : -1;
      if (a.seasoning) return a.index - b.index;
      if (a.weight === null || b.weight === null) {
        if (a.weight !== b.weight) return a.weight === null ? 1 : -1;
        return a.index - b.index;
      }
      return b.weight - a.weight || a.index - b.index;
    }).map(({ food }) => food);
}

/** A food-row icon matched on whole words, in specific-to-general order. */
export function foodRowEmoji(name: string): string {
  const text = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const has = (pattern: string) => new RegExp(`(?:^| )(?:${pattern})(?:$| )`).test(text);

  if (has("eggplants?|aubergines?")) return "🍆";
  if (has("peanut butters?|almond butters?|nut butters?|peanuts?")) return "🥜";
  // Almond milk is more specific than almond.
  if (!has("almond milks?") && has("almonds?|cashews?|walnuts?|pecans?|pistachios?|nuts?")) return "🌰";
  if (has("rice cakes?|crackers?")) return "🍘";
  if (has("tortillas?|wraps?")) return "🫓";
  if (has("pancakes?|waffles?")) return "🥞";
  if (has("bagels?")) return "🥯";
  if (has("coconuts?")) return "🥥";
  if (!has("cream cheeses?|ice creams?|cream of rice") && has("(?:almond|oat|soy) milks?|milks?|creams?|kefirs?|buttermilks?")) return "🥛";
  if (has("ice creams?")) return "🍨";
  if (has("cheddar|mozzarella|parmesan|parmigiano|feta|ricotta|cottage cheeses?|cream cheeses?|cheeses?")) return "🧀";
  if (has("butters?|ghee|margarines?")) return "🧈";
  if (has("yogurts?|yoghurts?|skyrs?|oats?|oatmeals?|granolas?|cereals?|cream of rice|rice powders?")) return "🥣";
  if (has("protein powders?|whey|casein|protein shakes?")) return "🥤";
  if (has("sauces?|ketchups?|salsas?|passatas?|canned tomato(?:es)?")) return "🥫";
  if (has("broths?|stocks?")) return "🍲";
  if (has("honeys?|maple syrups?|syrups?|agaves?")) return "🍯";
  if (has("eggs?|egg whites?")) return "🥚";
  if (has("chickens?|turkeys?")) return "🍗";
  if (has("shrimps?|prawns?")) return "🍤";
  if (has("salmons?|tunas?|cods?|tilapias?|basas?|fish(?:es)?")) return "🐟";
  if (has("bacons?")) return "🥓";
  if (has("beef|steaks?|mince|pork|lamb|ham|sausages?")) return "🥩";
  // Green beans are the vegetable exception to other beans.
  if (has("green beans?")) return "🥬";
  if (has("tofus?|beans?|chickpeas?|lentils?|edamame")) return "🫘";
  if (has("sweet potato(?:es)?|yams?")) return "🍠";
  if (has("potato(?:es)?")) return "🥔";
  if (has("pastas?|spaghetti|noodles?|macaroni")) return "🍝";
  if (has("rice|quinoa|couscous")) return "🍚";
  if (has("breads?|toasts?|buns?|sourdough")) return "🍞";
  if (has("flours?")) return "🌾";
  if (has("avocados?|guacamole")) return "🥑";
  if (has("broccolis?|cauliflowers?")) return "🥦";
  if (has("carrots?")) return "🥕";
  if (has("corns?")) return "🌽";
  if (has("cucumbers?|zucchinis?|courgettes?|pickles?")) return "🥒";
  if (has("tomato(?:es)?")) return "🍅";
  if (has("onions?|shallots?")) return "🧅";
  if (has("garlics?")) return "🧄";
  if (has("mushrooms?")) return "🍄";
  // Red pepper flakes are chilli, not bell pepper.
  if (has("red pepper flakes?|chili(?:s|es)?|chilli(?:s|es)?|jalapenos?|cayennes?|paprikas?")) return "🌶️";
  if (has("(?:bell|red|green|yellow|orange|sweet) peppers?")) return "🫑";
  if (has("spinach(?:es)?|kales?|lettuces?|cabbages?|asparagus(?:es)?|slaws?|greens")) return "🥬";
  if (has("mixed vegetables?|veggies?|salads?")) return "🥗";
  if (has("olives?")) return "🫒";
  if (has("blueberr(?:y|ies)")) return "🫐";
  if (has("strawberr(?:y|ies)|raspberr(?:y|ies)|berr(?:y|ies)")) return "🍓";
  if (has("bananas?")) return "🍌";
  if (has("apples?")) return "🍎";
  if (has("lemons?|limes?")) return "🍋";
  if (has("oranges?")) return "🍊";
  if (has("mango(?:es|s)?")) return "🥭";
  if (has("pineapples?")) return "🍍";
  if (has("grapes?")) return "🍇";
  if (has("peach(?:es)?")) return "🍑";
  if (has("watermelons?")) return "🍉";
  if (has("kiwis?")) return "🥝";
  if (has("chocolates?|cocoa|cacao")) return "🍫";
  if (has("coffees?|espressos?")) return "☕";
  if (has("teas?")) return "🍵";
  if (text === "water" || text === "plain water") return "💧";
  if (has("salt") || /(?:^| )seasonings?$/.test(text)) return "🧂";
  if (has("parsley|basil|cilantro|oregano|thyme|rosemary|herbs?|dill|mint")) return "🌿";
  return "🍽️";
}

/** Everything the results show for one import. A batch recipe is shown as one serving. */
export function importReveal(whole: ImportResult): Reveal {
  const title = whole.title;
  if (isMultiDay(whole)) {
    return {
      title,
      numbers: [{ value: whole.days.length, label: word(whole.days.length, "day") }, { value: whole.exercises.length, label: word(whole.exercises.length, "exercise") }],
      macros: [],
      unit: "day",
      rows: whole.days.map((d) => ({
        type: "day",
        dayNumber: d.dayNumber,
        name: d.focus || d.title,
        detail: `${count(d.exercises.length, "exercise")} · ${workText(d.exercises, importSetCount(d.exercises))}`,
        thumbs: d.exercises.slice(0, DAY_THUMBS).map((e) => ({ name: e.name, image: e.image, primary: e.primary })),
        more: Math.max(0, d.exercises.length - DAY_THUMBS),
      })),
    };
  }
  if (whole.kind === "workout") {
    const sets = importSetCount(whole.exercises);
    const rounds = wholeCircuitRounds(whole.exercises);
    return {
      title,
      numbers: [{ value: whole.exercises.length, label: word(whole.exercises.length, "exercise") }, rounds === null ? { value: sets, label: word(sets, "set") } : { value: rounds, label: word(rounds, "round") }],
      macros: [],
      unit: "exercise",
      rows: whole.exercises.map((e) => ({ type: "exercise", name: e.name, image: e.image, primary: e.primary, value: revealDose(e, rounds !== null) })),
    };
  }
  if (whole.kind !== "meal") return { title, numbers: [], macros: [], rows: [], unit: "food" };
  if (isMealIdeas(whole)) {
    // Separate meals are never added up: only how many there are.
    return {
      title,
      numbers: [{ value: whole.mealIdeas.length, label: word(whole.mealIdeas.length, "meal") }],
      macros: [],
      unit: "meal",
      rows: whole.mealIdeas.map((i) => {
        const chips = ideaChips(i);
        return { type: "meal", emoji: i.emoji, name: i.title, detail: count(i.foods.length, "food"), value: chips.calories, under: chips.protein };
      }),
    };
  }
  const batch = importServings(whole) > 1;
  const result = scaleImportResult(whole, 1);
  if (isFullDay(result)) {
    return {
      title,
      ...mealNumbers(result, "cal for the day", result.foods.length),
      unit: "meal",
      rows: importFoodSections(result.foods).map((g) => ({
        type: "meal",
        emoji: g.emoji,
        name: g.section ?? "Other",
        detail: g.foods.map((f) => f.name).join(", "),
        value: g.calories === null ? null : `${g.calories.toLocaleString("en-US")} cal`,
        under: null,
      })),
    };
  }
  return {
    title,
    ...mealNumbers(result, batch ? "cal per serving" : "cal", result.foods.length),
    unit: "food",
    // Sort the original amounts: serving rounding can turn a main food's tbsp into tsp.
    rows: scaleImportResult({ ...whole, foods: foodsInDisplayOrder(whole.foods) }, 1).foods.map((f) => ({ type: "food", emoji: foodRowEmoji(f.name), name: f.name, value: importFoodAmount(f) })),
  };
}

/** Row heights on the screen, the gap between rows and the room the "+ N more" line takes (its own gap included). */
export const REVEAL_GAP = 8;
export const REVEAL_MORE_HEIGHT = 44;
export function revealRowHeight(row: RevealRow): number {
  return row.type === "food" ? 60 : row.type === "day" ? 176 : 68;
}

/**
 * How many rows fit `available` px without scrolling, and the line for the
 * rest: "+ 19 more foods", "+ 4 more exercises", "+ 2 more meals". At least
 * one row always shows. The counts above the rows always use the full result.
 */
export function revealFit(reveal: Pick<Reveal, "rows" | "unit">, available: number): { shown: number; more: string | null } {
  const heights = reveal.rows.map(revealRowHeight);
  const used = (n: number) => heights.slice(0, n).reduce((sum, h) => sum + h, 0) + Math.max(0, n - 1) * REVEAL_GAP;
  if (used(heights.length) <= available) return { shown: heights.length, more: null };
  let shown = 1;
  while (shown + 1 < heights.length && used(shown + 1) + REVEAL_MORE_HEIGHT <= available) shown++;
  const rest = heights.length - shown;
  return { shown, more: rest > 0 ? `+ ${rest} more ${word(rest, reveal.unit)}` : null };
}

/** One spoken summary when the results land: the title and the counts, never each counting number. */
export function revealSummary(reveal: Pick<Reveal, "title" | "numbers" | "macros">): string {
  const parts = [...reveal.numbers.map((n) => `${n.value.toLocaleString("en-US")} ${n.label}`), ...reveal.macros.map((m) => `${m.value.toLocaleString("en-US")} g ${m.label.toLowerCase()}`)];
  return `${reveal.title}. ${parts.join(", ")}.`;
}

/* Timing of the results, in ms. */
/** Progress through a count-up, clamped so an early frame never produces a negative number. */
export function countUpProgress(now: number, start: number, ms: number): number {
  return Math.min(1, Math.max(0, (now - start) / ms));
}

export const REVEAL_ROWS_START = 350;
export const REVEAL_ROW_EVERY = 420;
export const REVEAL_ROW_MS = 500;
export const REVEAL_HOLD_MS = 1100;
/** When the last row has landed, counted from the start of the results. With reduced motion everything is there after one short fade. */
export function revealLandedAt(rows: number, reducedMotion: boolean): number {
  return reducedMotion ? 200 : REVEAL_ROWS_START + Math.max(0, rows - 1) * REVEAL_ROW_EVERY + REVEAL_ROW_MS;
}

/* ── Errors ────────────────────────────────────────────────────────── */

const ERRORS: Record<string, { title: string; body: string }> = {
  invalid_link: { title: "That isn't a reel link", body: "Copy the link from an Instagram reel or post and try again." },
  not_configured: { title: "Importing isn't ready yet", body: "We couldn't reach Instagram right now. Try again in a little while." },
  not_found: { title: "Instagram won't share this reel", body: "This happens when a reel is age-restricted, private or deleted. Try a different reel." },
  unclear: { title: "No workout or meal found", body: "We watched the reel but couldn't find exercises or foods in it. Try a different reel." },
  // Signed out there is no screenshot step, so the reel that could not be watched ends here.
  unwatched: { title: "We couldn't watch this reel", body: "Try again in a little while." },
  limited: IMPORT_LIMITED,
  failed: { title: "Something went wrong", body: "We couldn't finish reading the reel. Try again." },
};
export const importErrorCopy = (code: string) => ERRORS[code] ?? ERRORS["failed"]!;

export type ImportErrorAction = "paste" | "retry" | "close";
export type ImportErrorButton = { label: string; action: ImportErrorAction };
export type ImportErrorView = { title: string; body: string; icon: "lock" | "search" | "clock" | "alert"; main: ImportErrorButton; secondary: ImportErrorButton | null };

const CLOSE: ImportErrorButton = { label: "Close", action: "close" };
/**
 * The dark error screen for one error code. `canPaste` is true where the
 * paste-a-link sheet exists (signed in); the signed-out page has none, so a
 * reel Instagram won't share only offers Close there.
 */
export function importErrorView(code: string, canPaste: boolean): ImportErrorView {
  const copy = importErrorCopy(code);
  // The limit title loses its final full stop on this screen only.
  const text = { title: code === "limited" ? copy.title.replace(/\.$/, "") : copy.title, body: copy.body };
  if (code === "not_found") return { ...text, icon: "lock", main: canPaste ? { label: "Try a different reel", action: "paste" } : CLOSE, secondary: canPaste ? CLOSE : null };
  if (code === "unclear") return { ...text, icon: "search", main: CLOSE, secondary: null };
  if (code === "limited") return { ...text, icon: "clock", main: CLOSE, secondary: null };
  if (code === "unwatched") return { ...text, icon: "alert", main: CLOSE, secondary: null };
  if (code === "invalid_link") return { ...text, icon: "alert", main: CLOSE, secondary: null };
  return { ...text, icon: "alert", main: { label: "Try again", action: "retry" }, secondary: CLOSE };
}
