import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NewSheet, NewSheetButton } from "./NewSheet";

/**
 * Two-choice confirm bottom sheet: the safe action is the full-width pill,
 * the destructive action is centered red text right under it. Escape and
 * drag-down close the sheet, which counts as the safe choice.
 */
export function NewConfirmSheet({ open, onOpenChange, title, subtitle, hideTitle = false, action, cancelLabel = "Cancel", busy = false, error = null, onConfirm }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; subtitle?: string; hideTitle?: boolean;
  action: string; cancelLabel?: string; busy?: boolean; error?: string | null; onConfirm: () => void;
}) {
  return <NewSheet open={open} onOpenChange={onOpenChange} title={title} hideTitle={hideTitle} {...(subtitle ? { subtitle } : {})}>
    {error && <p role="alert" className="mb-2 text-[13px] text-[var(--new-destructive)]">{error}</p>}
    <NewSheetButton secondary data-confirm-sheet="cancel" className={hideTitle ? "mt-0" : "mt-[6px]"} onClick={() => onOpenChange(false)}>{cancelLabel}</NewSheetButton>
    <Button variant="ghost" data-confirm-sheet="action" disabled={busy} aria-busy={busy} onClick={onConfirm} className="mt-2 h-11 min-h-[44px] w-full gap-2 rounded-[22px] bg-transparent text-[16px] font-bold text-[var(--new-destructive)] hover:bg-transparent hover:text-[var(--new-destructive)] disabled:opacity-60">
      {busy && <Loader2 aria-hidden className="!size-4 animate-spin motion-reduce:animate-none" />}{action}
    </Button>
  </NewSheet>;
}
