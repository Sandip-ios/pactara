import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { BLOCKED_WORDS_MESSAGE, isBlockedWordsError } from "@/lib/word-filter";
import { useWordFilter } from "@/lib/use-word-filter";

/** Red line under a field whose text the word filter rejected. */
export function BlockedWordsNote({ show, className = "" }: { show: boolean; className?: string }) {
  if (!show) return null;
  return (
    <p role="alert" className={`flex items-start gap-1.5 text-[13px] leading-[1.35] ${className}`} style={{ color: "var(--new-destructive)" }}>
      <AlertCircle size={15} className="mt-[1px] shrink-0" aria-hidden />
      <span>{BLOCKED_WORDS_MESSAGE}</span>
    </p>
  );
}

/** Outline applied to the rejected field (1.5px, destructive). */
export const blockedOutline = (on: boolean) => (on ? { outline: "1.5px solid var(--new-destructive)", outlineOffset: 0 } : undefined);

/**
 * Field state for the word filter: `precheck(texts)` flags instantly from the
 * client copy of the list; `catchServer(err)` flags when the database rejected
 * the write (returns true when it handled the error). Editing calls `clear()`.
 */
export function useBlockedWords() {
  const has = useWordFilter();
  const [blocked, setBlocked] = useState(false);
  return {
    blocked,
    clear: () => { if (blocked) setBlocked(false); },
    precheck: (...texts: (string | null | undefined)[]) => { const hit = texts.some((t) => has(t)); if (hit) setBlocked(true); return hit; },
    catchServer: (err: unknown) => { if (isBlockedWordsError(err)) { setBlocked(true); return true; } return false; },
  };
}
