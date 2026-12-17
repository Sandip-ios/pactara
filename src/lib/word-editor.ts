import { cleanWord } from "./day-filter";

/** What the full-screen word editor is holding before Done. Nothing reaches the clip until then. */
export type WordDraft = { word: string; color: string; colorPicked: boolean };
export type WordEditorResult = { word: string; color: string; colorPicked: boolean };

export const EDITOR_FONT_MAX = 96;
export const EDITOR_FONT_MIN = 28;
/** Room kept free so a slightly wider real font still fits. */
const FIT_SAFETY = 0.94;
/** A visible area this much shorter than the screen means the keyboard is up. */
const KEYBOARD_MIN = 150;

export const startDraft = (word: string, color: string): WordDraft => ({ word: cleanWord(word), color, colorPicked: false });
/** Typing follows the same rules as before: uppercase, single spaces, same length limit. */
export const typeDraft = (draft: WordDraft, input: string): WordDraft => ({ ...draft, word: cleanWord(input) });
/** A word pick replaces whatever was typed. */
export const pickDraftWord = (draft: WordDraft, word: string): WordDraft => ({ ...draft, word: cleanWord(word) });
export const pickDraftColor = (draft: WordDraft, color: string): WordDraft => ({ ...draft, color, colorPicked: true });

/**
 * Cancel hands back exactly what the editor opened with. Done hands back the draft; an empty
 * word falls back to the previous one (or the default), and the color only counts as chosen
 * when a circle was tapped.
 */
export function closeWordEditor(how: "done" | "cancel", start: { word: string; color: string }, draft: WordDraft, fallbackWord: string): WordEditorResult {
  if (how === "cancel") return { word: start.word, color: start.color, colorPicked: false };
  return { word: draft.word.trim() || start.word.trim() || fallbackWord, color: draft.color, colorPicked: draft.colorPicked };
}

/**
 * Font size for the big word: full size when it fits on one line, otherwise the largest size
 * at which it fits on two. `measure` gives a text's width at EDITOR_FONT_MAX.
 */
export function wordFontSize(word: string, width: number, measure: (text: string) => number): number {
  const text = word.trim();
  const room = width * FIT_SAFETY;
  if (!text || room <= 0) return EDITOR_FONT_MAX;
  let widest = measure(text);
  const words = text.split(" ");
  for (let i = 1; i < words.length; i++) {
    widest = Math.min(widest, Math.max(measure(words.slice(0, i).join(" ")), measure(words.slice(i).join(" "))));
  }
  if (widest <= room) return EDITOR_FONT_MAX;
  return Math.max(EDITOR_FONT_MIN, Math.min(EDITOR_FONT_MAX, Math.floor((EDITOR_FONT_MAX * room) / widest)));
}

/**
 * Where the overlay sits: exactly on the visible area above the keyboard, wherever iOS has
 * moved it. Null without visualViewport, where the overlay simply fills the screen.
 */
export function editorFrame(layoutHeight: number, visible?: { height: number; offsetTop: number } | null) {
  if (!visible) return null;
  return { top: Math.max(0, visible.offsetTop), height: visible.height, keyboardOpen: layoutHeight - visible.height > KEYBOARD_MIN };
}
