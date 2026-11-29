/** Copy for the empty crew chat line. No dangling space, no placeholder emoji. */
export function chatEmptyLine(name?: string | null, emoji?: string | null): string {
  const n = (name ?? "").trim();
  if (!n) return "Be the first to say something!";
  const e = (emoji ?? "").trim();
  return `Be the first to say something to ${e ? `${e} ` : ""}${n}!`;
}
