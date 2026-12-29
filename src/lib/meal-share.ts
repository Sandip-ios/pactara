/**
 * Share links for single meals (/meal/<code>) and Instagram imports
 * (/i/<shortcode>): the pure rules. Addresses, titles, preview lines and what
 * a public meal page may show live here so the server, the pages, the link
 * previews and the tests agree.
 */
import { mealItemSections, mealNumbers, type MealSnapshot, type Nutrition } from "@/lib/meals";
import { importSummaryLine, importTotals, importWorkoutStats, isMealIdeas, isMultiDay, scaleImportResult, type ImportResult } from "@/lib/instagram-import";
import { isShareCode, SHARE_ORIGIN, shareText, shareTitle } from "@/lib/workout-share";

export { isShareCode, SHARE_ORIGIN };

export const mealShareUrl = (code: string) => `${SHARE_ORIGIN}/meal/${code}`;
export const importShareUrl = (shortcode: string) => `${SHARE_ORIGIN}/i/${shortcode}`;
/** The reel a /i/ link stands for; /import reads any reel or post by its shortcode. */
export const reelUrlOf = (shortcode: string) => `https://www.instagram.com/reel/${shortcode}/`;

/** What the share menu gets. A creator's meal or workout is never called "my". */
export function sharePayload(name: string, url: string, mine: boolean): { title: string; text: string; url: string } {
  return { title: shareTitle(name), text: mine ? shareText(name) : `Try ${name} on Pactara`, url };
}

export type SharedMealSection = { section: string | null; calories: number | null; items: { name: string; amount: string; note?: string }[] };

/** A meal link as anyone may see it: nothing about the owner but a first name, and only when it may be shown. */
export type PublicSharedMeal = {
  code: string;
  name: string;
  ownerFirstName: string | null;
  /** Set when the meal came from a reel: the page then credits the creator instead of the member. */
  reel: { url: string; credit: string | null; cover: string | null } | null;
  totals: Nutrition;
  sections: SharedMealSection[];
  /** Changes with every edit, so link previews never keep an old picture. */
  version: string;
};

const MACROS = ["calories", "protein", "carbs", "fat"] as const;
const LABELS = { calories: "Cal", protein: "Protein", carbs: "Carbs", fat: "Fat" } as const;
const NO_NUMBERS: Nutrition = { calories: null, protein: null, carbs: null, fat: null };
const n = (v: number) => Math.round(v).toLocaleString("en-US");

/** The parts of a stored meal that may leave the server. */
export function publicMealContent(snapshot: MealSnapshot): Pick<PublicSharedMeal, "totals" | "sections"> {
  const numbers = mealNumbers(snapshot);
  return {
    totals: Object.fromEntries(MACROS.map((k) => [k, numbers[k] == null ? null : Math.round(numbers[k])])) as Nutrition,
    sections: mealItemSections(snapshot).map((g) => ({
      section: g.section,
      calories: g.calories,
      items: g.items.map((i) => ({ name: i.name, amount: i.amount, ...(i.note ? { note: i.note } : {}) })),
    })),
  };
}

/** Under 18: the same meal without a single calorie or macro number. */
export function sharedMealForViewer(meal: PublicSharedMeal, under18: boolean): PublicSharedMeal {
  return under18 ? { ...meal, totals: NO_NUMBERS, sections: meal.sections.map((s) => ({ ...s, calories: null })) } : meal;
}

/** The stat tiles; a total nobody knows is left out, never shown as 0. */
export function mealTiles(totals: Nutrition): { label: string; value: string }[] {
  return MACROS.flatMap((k) => (totals[k] == null ? [] : [{ label: LABELS[k], value: `${n(totals[k])}${k === "calories" ? "" : " g"}` }]));
}

const foodCount = (count: number) => `${count} ${count === 1 ? "food" : "foods"}`;
export const mealFoodCount = (sections: readonly SharedMealSection[]) => foodCount(sections.reduce((sum, s) => sum + s.items.length, 0));

/** "1,293 cal · 191 g protein", or "5 foods" when there are no such numbers. */
function numbersLine(totals: Nutrition, foods: string): string {
  return [totals.calories == null ? null : `${n(totals.calories)} cal`, totals.protein == null ? null : `${n(totals.protein)} g protein`].filter(Boolean).join(" · ") || foods;
}
export const mealPreviewLine = (meal: Pick<PublicSharedMeal, "totals" | "sections">) => numbersLine(meal.totals, mealFoodCount(meal.sections));

/** "6 exercises · 3 min", "2 workouts · 12 exercises", "5 meal ideas", or a meal's numbers (one serving of a batch, as /import shows it). */
export function importPreviewLine(result: ImportResult): string {
  if (isMultiDay(result) || isMealIdeas(result)) return importSummaryLine(result);
  if (result.kind === "workout") {
    const s = importWorkoutStats(result.exercises);
    return `${s.exercises} ${s.exercises === 1 ? "exercise" : "exercises"} · ${s.minutes} min`;
  }
  return numbersLine(importTotals(scaleImportResult(result, 1).foods), foodCount(result.foods.length));
}

/** Head tags of a shared link: the name, one line and our own picture. Always noindex. */
export function sharedLinkHead(o: { url: string; title: string; line: string; image: string | null }) {
  return {
    meta: [
      { title: o.title },
      { name: "description", content: o.line },
      { property: "og:title", content: o.title },
      { property: "og:description", content: o.line },
      { property: "og:type", content: "website" },
      { property: "og:url", content: o.url },
      { name: "twitter:card", content: o.image ? "summary_large_image" : "summary" },
      { name: "twitter:title", content: o.title },
      { name: "twitter:description", content: o.line },
      { name: "robots", content: "noindex" },
      ...(o.image
        ? [
            { property: "og:image", content: o.image },
            { property: "og:image:width", content: "1200" },
            { property: "og:image:height", content: "630" },
            { name: "twitter:image", content: o.image },
          ]
        : []),
    ],
    links: [{ rel: "canonical", href: o.url }],
  };
}

export const UNAVAILABLE_TITLE = "This link isn't available";
export function mealHead(code: string, meal: PublicSharedMeal | null | undefined) {
  return meal
    ? sharedLinkHead({ url: mealShareUrl(code), title: shareTitle(meal.name), line: mealPreviewLine(meal), image: `${SHARE_ORIGIN}/api/public/og/meal/${code}?v=${meal.version}` })
    : sharedLinkHead({ url: mealShareUrl(code), title: `${UNAVAILABLE_TITLE} · Pactara`, line: "A meal shared on Pactara.", image: null });
}

/** What a link preview says about an import; null until the reel has been read. */
export type ImportPreview = { title: string; line: string };
export function importHead(shortcode: string, preview: ImportPreview | null | undefined, valid: boolean) {
  const url = importShareUrl(shortcode);
  if (!valid) return sharedLinkHead({ url: SHARE_ORIGIN, title: `${UNAVAILABLE_TITLE} · Pactara`, line: "An import shared on Pactara.", image: null });
  return preview
    ? sharedLinkHead({ url, title: shareTitle(preview.title), line: preview.line, image: `${SHARE_ORIGIN}/api/public/og/import/${shortcode}` })
    : sharedLinkHead({ url, title: "Import from Instagram · Pactara", line: "Turn an Instagram reel into a workout or meal you can save on Pactara.", image: null });
}
