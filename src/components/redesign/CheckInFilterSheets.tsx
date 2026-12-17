import { NewSheet, NewSheetButton } from "@/components/redesign/NewSheet";
import { Pencil } from "lucide-react";
import { WORD_CHIPS } from "@/lib/day-filter";
import { titleWord } from "@/lib/day-filter-ui";

/** The "Your word" sheet: chips and colors, no text field. "Type your own" opens the full-screen WordEditor. Shared by the review step and the native camera. */
export function YourWordSheet(p: {
  open: boolean; onOpenChange: (open: boolean) => void;
  /** The workout title the word was picked from, if any. */
  pickedFrom: string | null;
  word: string; onWord: (word: string) => void;
  /** Opens the full-screen word editor; the sheet itself has no text field. */
  onType: () => void;
  colors: readonly { color: string; label: string }[];
  /** The color the word shows right now. */
  shownColor: string; onColor: (color: string) => void;
}) {
  // The editor may take the caret as this sheet closes; do not hand focus back to the word pill.
  return <NewSheet open={p.open} onOpenChange={p.onOpenChange} title="Your word" onCloseAutoFocus={(e) => e.preventDefault()}
    subtitle={p.pickedFrom ? `Picked from ${p.pickedFrom}. Change it anytime.` : "Pick a word"}>
    <div className="flex flex-wrap gap-2">
      {WORD_CHIPS.map((c) => { const on = p.word === c.word; return <button key={c.key} type="button" aria-pressed={on} onClick={() => p.onWord(c.word)}
        className={`flex h-9 items-center rounded-full px-3.5 text-[14px] font-semibold ${on ? "border-[1.5px] border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]" : "border border-[#E7E3DE] bg-[var(--new-white)] text-[var(--new-ink)]"}`}>{c.label}</button>; })}
    </div>
    <div className="mt-4">
      <span id="type-your-own" className="text-[13px] font-bold text-[var(--new-muted)]">Type your own</span>
      <button type="button" aria-labelledby="type-your-own" aria-description={p.word ? `Now ${p.word}` : "Empty"} onClick={p.onType}
        className="mt-1.5 flex h-12 w-full items-center gap-2 rounded-[14px] border border-[#E7E3DE] bg-[var(--new-white)] px-3.5 text-left text-[16px] font-bold uppercase text-[var(--new-ink)]">
        <span className={`min-w-0 flex-1 truncate ${p.word ? "" : "text-[var(--new-chevron)]"}`}>{p.word || "Add a word"}</span>
        <Pencil aria-hidden className="size-4 shrink-0 text-[var(--new-muted)]" />
      </button>
    </div>
    <p className="mt-4 text-[11px] font-extrabold tracking-[1px] text-[var(--new-muted)]">COLOR</p>
    <div className="mt-2 flex w-full justify-between" role="radiogroup" aria-label="Color">
      {p.colors.map(({ color: c, label }, i) => { const on = p.shownColor.toUpperCase() === c.toUpperCase(); return <button key={`${c}-${i}`} type="button" role="radio" aria-checked={on}
        aria-label={label} onClick={() => p.onColor(c)}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${on ? "ring-2 ring-[#7C3AED] ring-offset-2" : ""}`}>
        <span className="h-9 w-9 rounded-full border border-[#E7E3DE]" style={{ background: c }} /></button>; })}
    </div>
    <NewSheetButton onClick={() => p.onOpenChange(false)}>Done</NewSheetButton>
  </NewSheet>;
}

/** The one-time "New: Filters" sheet with a before and after of the member's own picture. */
export function FilterIntroSheet(p: {
  open: boolean; onClose: () => void;
  before: string | null; after: string | null;
  word: string;
  onTry: () => void;
}) {
  return <NewSheet open={p.open} onOpenChange={(open) => { if (!open) p.onClose(); }} title="New: Filters" hideTitle
    description="Put your workout behind you in big letters. Swipe through the circles to try a filter.">
    <div className="flex flex-col items-center text-center" data-testid="filter-intro">
      <div className="flex justify-center gap-3">
        {([["Before", p.before], [titleWord(p.word) || "Filter", p.after]] as const).map(([chip, still], i) => <div key={i} className="relative h-[200px] w-[132px] overflow-hidden rounded-[16px] bg-[#2A2730]">
          {still && <img src={still} alt="" className="h-full w-full object-cover" />}
          <span className="absolute left-2 top-2 max-w-[calc(100%-16px)] truncate rounded-full bg-[rgba(20,18,24,.72)] px-2.5 py-1 text-[11px] font-bold leading-[14px] text-[var(--new-white)]">{chip}</span>
        </div>)}
      </div>
      <h2 className="mt-5 text-[22px] font-extrabold leading-[1.2] text-[var(--new-ink)]">New: Filters</h2>
      <p className="mt-2 text-[15px] leading-[1.45] text-[var(--new-muted)]">Put your workout behind you in big letters, like BACK DAY or LEG DAY. Swipe through the circles to try a filter, then tap the word at the top to change it.</p>
      <NewSheetButton className="mt-5" onClick={p.onTry}>Try a filter</NewSheetButton>
      <button type="button" onClick={p.onClose} className="mt-1 h-12 w-full text-[16px] font-bold text-[var(--new-ink)]">Not now</button>
    </div>
  </NewSheet>;
}
