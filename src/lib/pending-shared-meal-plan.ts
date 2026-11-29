import { isMealPlanSlug } from "@/lib/meal-plans/public-meal-plan";

/**
 * A shared meal plan link opened while signed out (or signed in from the web
 * page). Home opens that plan's page once; it never starts the plan. 24h.
 */
const KEY = "pending-shared-meal-plan";
const TTL_MS = 86_400_000;

export function setPendingSharedMealPlan(slug: string, now = Date.now()) {
  try {
    if (isMealPlanSlug(slug)) localStorage.setItem(KEY, JSON.stringify({ slug, at: now }));
  } catch {
    /* storage unavailable */
  }
}

export function peekPendingSharedMealPlan(now = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { slug?: unknown; at?: unknown };
    if (!isMealPlanSlug(v.slug) || typeof v.at !== "number" || now - v.at > TTL_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return v.slug;
  } catch {
    return null;
  }
}

export function clearPendingSharedMealPlan() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}

export function takePendingSharedMealPlan(now = Date.now()): string | null {
  const slug = peekPendingSharedMealPlan(now);
  clearPendingSharedMealPlan();
  return slug;
}
