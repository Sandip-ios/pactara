import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Ban, Flag, Trash2 } from "lucide-react";
import { newToastApi as toast } from "@/components/redesign/new-toast";
import { setUserBlock } from "@/lib/safety.functions";
import { reportConfirmation, reportReasons, type SafetyReport } from "@/lib/safety-rules";
import { blockConfirmBody, memberFirstName } from "@/lib/redesign-profile";
import { NewSheet, NewSheetButton, NewSheetCheckbox, NewSheetChevron, NewSheetMenuIcon, NewSheetRow } from "./NewSheet";
import { NewConfirm } from "./NewConfirm";

export type CommentMenuTarget = { id: string; userId: string; name: string; body: string; mine: boolean; canDelete: boolean };
type Reason = SafetyReport["reason"];

/**
 * New-version comment actions, shared by check-in and post comments: the stacked
 * menu (quote, Report, Delete for the post owner, Block), the report sheet and
 * the delete/block confirms. The caller supplies how to delete and report.
 */
export function useCommentMenu({ onDelete, onReport }: {
  onDelete: (id: string) => Promise<unknown>;
  onReport: (t: CommentMenuTarget, reason: Reason, details: string, alsoBlock: boolean) => Promise<unknown>;
}) {
  const qc = useQueryClient();
  const blockFn = useServerFn(setUserBlock);
  const [target, setTarget] = useState<CommentMenuTarget | null>(null);
  const [sheet, setSheetState] = useState<"menu" | "report" | null>(null);
  // Stacked drawers leave a closed overlay that swallows taps, so unmount them once the close animation ends.
  const [layer, setLayer] = useState(false);
  const current = useRef<"menu" | "report" | null>(null);
  const setSheet = (next: "menu" | "report" | null) => {
    current.current = next; setSheetState(next);
    if (next) setLayer(true); else setTimeout(() => { if (!current.current) setLayer(false); }, 320);
  };
  const [confirm, setConfirm] = useState<"block" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(false);
  const first = target ? memberFirstName(target.name, null) : "";
  const later = (fn: () => void) => { setSheet(null); setTimeout(fn, 350); };

  const open = (t: CommentMenuTarget) => {
    (document.activeElement as HTMLElement | null)?.blur();
    setTarget(t); setSheet("menu");
  };
  const sendReport = async () => {
    if (!target || !reason || busy) return;
    setBusy(true);
    try {
      await onReport(target, reason, details.trim(), alsoBlock);
      if (alsoBlock) await qc.invalidateQueries();
      setSheet(null); toast.success(reportConfirmation(alsoBlock ? first : undefined));
    } catch { toast.error("Could not send report. Please try again."); }
    finally { setBusy(false); }
  };
  const doConfirm = async () => {
    if (!target || busy) return;
    setBusy(true); setError(null);
    try {
      if (confirm === "delete") { await onDelete(target.id); toast.success("Comment deleted"); }
      else { await blockFn({ data: { userId: target.userId, blocked: true } }); await qc.invalidateQueries(); toast.success(`${first} blocked`); }
      setConfirm(null);
    } catch { setError(confirm === "delete" ? "Could not delete. Try again." : "Could not block. Try again."); }
    finally { setBusy(false); }
  };
  const deleteRow = <NewSheetRow destructive title="Delete comment" leading={<NewSheetMenuIcon><Trash2 className="text-[var(--new-destructive)]" /></NewSheetMenuIcon>} onClick={() => later(() => { setError(null); setConfirm("delete"); })} />;

  const ui = <>
    {layer && <>
    <NewSheet open={sheet === "menu"} onOpenChange={(o) => setSheet(o ? "menu" : null)} title="Comment options" hideTitle>
      {target && <>
        <p className="truncate border-b border-[var(--new-divider)] pb-[10px] pt-[2px] text-[13px] text-[var(--new-muted)]"><strong className="text-[var(--new-ink)]">{target.mine ? "You" : target.name}</strong> {target.body}</p>
        {target.mine ? deleteRow : <>
          <NewSheetRow title="Report comment" subtitle="Tell us what's going on. We review every report within 24 hours." leading={<NewSheetMenuIcon><Flag /></NewSheetMenuIcon>} trailing={<NewSheetChevron />} onClick={() => { setReason(null); setDetails(""); setAlsoBlock(false); setSheet("report"); }} />
          {target.canDelete && deleteRow}
          <NewSheetRow destructive title={`Block ${first}`} leading={<NewSheetMenuIcon><Ban className="text-[var(--new-destructive)]" /></NewSheetMenuIcon>} onClick={() => later(() => { setError(null); setConfirm("block"); })} />
        </>}
      </>}
    </NewSheet>
    <NewSheet open={sheet === "report"} onOpenChange={(o) => { if (!busy) setSheet(o ? "report" : null); }} title="Report comment" subtitle={`What's going on? ${first} won't know who reported them.`}>
      <div role="radiogroup" aria-label="Reason">
        {reportReasons.map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={reason === value} className="new-report-radio" onClick={() => setReason(value)}><span>{label}</span><span className={`new-report-dot${reason === value ? " on" : ""}`} aria-hidden /></button>)}
      </div>
      <textarea className="new-report-details" value={details} maxLength={500} placeholder="Add details (optional)" aria-label="Add details (optional)" onChange={(e) => setDetails(e.target.value)} />
      <button type="button" role="checkbox" aria-checked={alsoBlock} className="new-report-block" onClick={() => setAlsoBlock((v) => !v)}><NewSheetCheckbox checked={alsoBlock} /><span>Also block {first}</span></button>
      <NewSheetButton disabled={!reason || busy} onClick={() => void sendReport()}>Send report</NewSheetButton>
    </NewSheet>
    </>}
    <NewConfirm open={confirm !== null} onOpenChange={(o) => { if (!o) setConfirm(null); }}
      title={confirm === "delete" ? (target && !target.mine ? `Delete ${first}'s comment?` : "Delete comment?") : `Block ${first}?`}
      subtitle={confirm === "delete" ? (target && !target.mine ? `This can't be undone. ${first} won't be told.` : "This can't be undone.") : blockConfirmBody(first, null)}
      {...(confirm === "block" ? { note: "You can unblock them in Blocked people." } : {})}
      action={confirm === "delete" ? "Delete" : "Block"} busy={busy} error={error} onConfirm={() => void doConfirm()} />
  </>;
  return { open, ui, selectedId: sheet || confirm ? target?.id ?? null : null };
}
