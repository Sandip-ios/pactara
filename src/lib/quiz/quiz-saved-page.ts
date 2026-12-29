/** The little the "Your plan is saved" page needs, kept on the device so a refresh still shows it. The quiz answers are gone by then. */
import { cleanName } from "./quiz-flow";
import type { SavedCards } from "./quiz-types";
import { UTM_KEYS, type Utm } from "./quiz-visitor";
import { SAVED_KEY } from "./quiz-key";

export type SavedPage = { name: string; email: string; ageNote: boolean; newAccount: boolean; cards: SavedCards; utm: Utm };
let memory: SavedPage | null = null;

export function parseSavedPage(raw: unknown): SavedPage | null {
  const r = raw as Partial<SavedPage> | null;
  if (!r || typeof r !== "object" || typeof r.email !== "string" || !r.cards) return null;
  const w = r.cards.workout, m = r.cards.meal;
  const workout = w && typeof w.name === "string" && typeof w.photo === "string" ? { name: w.name, photo: w.photo } : null;
  const meal = m && typeof m.name === "string" && typeof m.when === "string" ? { when: m.when, name: m.name, photo: typeof m.photo === "string" ? m.photo : null } : null;
  if (!workout && !meal) return null;
  const utm: Utm = {};
  for (const k of UTM_KEYS) if (typeof r.utm?.[k] === "string") utm[k] = r.utm[k];
  return { name: cleanName(typeof r.name === "string" ? r.name : ""), email: r.email, ageNote: r.ageNote === true, newAccount: r.newAccount === true, cards: { workout, meal }, utm };
}
export function readSavedPage(): SavedPage | null {
  try { const raw = localStorage.getItem(SAVED_KEY); if (raw) return parseSavedPage(JSON.parse(raw)); } catch { /* storage unavailable */ }
  return memory;
}
export function writeSavedPage(p: SavedPage): void {
  memory = p;
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(p)); } catch { /* storage unavailable */ }
}
export function clearSavedPage(): void {
  memory = null;
  try { localStorage.removeItem(SAVED_KEY); } catch { /* storage unavailable */ }
}
