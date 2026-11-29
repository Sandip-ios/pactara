/**
 * Offensive-word filter, client side. The source of truth is the database
 * (public.blocked_terms + enforce_word_filter triggers); this mirrors its
 * normalisation and pattern so screens can warn before submit.
 * Keep normalizeForFilter / termPattern in step with
 * public.word_filter_normalize / public.word_filter_term_pattern.
 */

export const BLOCKED_WORDS_CODE = "PACTARA_BLOCKED_WORDS";
export const BLOCKED_WORDS_MESSAGE = "Some words here aren't allowed on Pactara. Edit it and try again.";

export function normalizeForFilter(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[!|](?=[a-z0-9@$])/g, "i")
    .replace(/[0134@$57]/g, (c) => ({ "0": "o", "1": "i", "3": "e", "4": "a", "@": "a", "$": "s", "5": "s", "7": "t" })[c] ?? c)
    .replace(/['’`]/g, "")
    .replace(/\s+/g, " ");
}

const letters = (w: string, sep: string) => w.split("").map((l) => l + "+").join(sep);

export function termPattern(term: string): string {
  if (!term.includes(" ")) return `(${letters(term, "[._-]?")}|${letters(term, "[ ._-]+")})(e?s)?`;
  return term.split(" ").map((w) => letters(w, "[._-]?")).join("[ ._-]+");
}

export function buildWordFilter(terms: readonly string[]): (text: string | null | undefined) => boolean {
  const clean = terms.filter((t) => /^[a-z]+( [a-z]+)*$/.test(t)).sort((a, b) => b.length - a.length);
  if (clean.length === 0) return () => false;
  const re = new RegExp(`(^|[^a-z])(${clean.map(termPattern).join("|")})([^a-z]|$)`);
  return (text) => !!text && text.trim() !== "" && re.test(normalizeForFilter(text));
}

/** True when a write failed because the server's word filter rejected it. */
export function isBlockedWordsError(err: unknown): boolean {
  if (!err) return false;
  const hit = (v: unknown) => typeof v === "string" && (v.includes(BLOCKED_WORDS_CODE) || v.includes(BLOCKED_WORDS_MESSAGE));
  if (typeof err === "string") return hit(err);
  if (typeof err === "object") {
    const e = err as { message?: unknown; details?: unknown; cause?: unknown };
    if (hit(e.message) || hit(e.details)) return true;
    if (e.cause && e.cause !== err) return isBlockedWordsError(e.cause);
  }
  return false;
}

/** Message for a failed write: the filter sentence when the word filter rejected it, else the given text. */
export function writeErrorMessage(err: unknown, fallback: string): string {
  return isBlockedWordsError(err) ? BLOCKED_WORDS_MESSAGE : fallback;
}

/** Which column the server rejected ("profiles.bio" -> "bio"), when the error names one. */
export function blockedColumn(err: unknown): string | null {
  const msg = err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string" ? (err as { message: string }).message : String(err ?? "");
  const hint = err && typeof err === "object" && typeof (err as { hint?: unknown }).hint === "string" ? (err as { hint: string }).hint : "";
  const m = `${msg} ${hint}`.match(/\b[a-z_]+\.([a-z_]+)\b/);
  return isBlockedWordsError(err) && m ? m[1]! : null;
}
