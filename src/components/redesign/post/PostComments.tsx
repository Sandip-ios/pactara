import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Ban, Flag, MoreHorizontal, Trash2 } from "lucide-react";
import { newToastApi as toast } from "@/components/redesign/new-toast";
import { addSocialPostComment, deleteSocialPostComment, getSocialPostComments, reportSocialPostComment } from "@/lib/posts.functions";
import { setUserBlock } from "@/lib/safety.functions";
import { reportConfirmation, reportReasons, type SafetyReport } from "@/lib/safety-rules";
import { blockConfirmBody, memberFirstName } from "@/lib/redesign-profile";
import { NewSheet, NewSheetButton, NewSheetCheckbox, NewSheetChevron, NewSheetMenuIcon, NewSheetRow } from "../NewSheet";
import { NewConfirm } from "../NewConfirm";
import { BlockedWordsNote, blockedOutline, useBlockedWords } from "../BlockedWordsNote";
import { INK, MUTED, PURPLE } from "./PostBits";

type Comment = Awaited<ReturnType<typeof getSocialPostComments>>[number];

export function PostCommentsSheet({ postId, open, onOpenChange, canComment }: { postId: string; open: boolean; onOpenChange: (o: boolean) => void; canComment: boolean }) {
  const qc = useQueryClient();
  const key = ["social-post-comments", postId];
  const list = useQuery({ queryKey: key, queryFn: () => getSocialPostComments({ data: { id: postId } }), enabled: open && canComment });
  const addFn = useServerFn(addSocialPostComment);
  const delFn = useServerFn(deleteSocialPostComment);
  const reportFn = useServerFn(reportSocialPostComment);
  const blockFn = useServerFn(setUserBlock);
  const [text, setText] = useState("");
  const words = useBlockedWords();
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<Comment | null>(null);
  const [sheet, setSheetState] = useState<"menu" | "report" | null>(null);
  // Stacked drawers leave a closed overlay that swallows taps, so unmount them once the close animation ends.
  const [layer, setLayer] = useState(false);
  const current = useRef<"menu" | "report" | null>(null);
  const setSheet = (next: "menu" | "report" | null) => {
    current.current = next; setSheetState(next);
    if (next) setLayer(true); else setTimeout(() => { if (!current.current) setLayer(false); }, 320);
  };
  const [confirm, setConfirm] = useState<"block" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<SafetyReport["reason"] | null>(null);
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(false);
  const first = target ? memberFirstName(target.name, null) : "";
  const refresh = async () => { await qc.invalidateQueries({ queryKey: key }); for (const k of [["social-post", postId], ["crew-social-posts"], ["home-social-posts"], ["my-social-posts"], ["member-social-posts"], ["group-feed"]]) void qc.invalidateQueries({ queryKey: k }); };
  const send = async () => {
    if (!text.trim() || busy || words.blocked) return;
    if (words.precheck(text)) return;
    setBusy(true);
    try { await addFn({ data: { id: postId, body: text } }); setText(""); await refresh(); }
    catch (e) { if (!words.catchServer(e)) toast.error("Could not post. Try again."); }
    finally { setBusy(false); }
  };
  const openMenu = (c: Comment) => {
    (document.activeElement as HTMLElement | null)?.blur();
    setTarget(c); setSheet("menu");
  };
  const later = (fn: () => void) => { setSheet(null); setTimeout(fn, 350); };
  const sendReport = async () => {
    if (!target || !reason || busy) return;
    setBusy(true);
    try {
      await reportFn({ data: { id: target.id, reason, details: details.trim(), alsoBlock } });
      if (alsoBlock) await qc.invalidateQueries();
      setSheet(null); toast.success(reportConfirmation(alsoBlock ? first : undefined));
    } catch { toast.error("Could not send report. Please try again."); }
    finally { setBusy(false); }
  };
  const doConfirm = async () => {
    if (!target || busy) return;
    setBusy(true); setError(null);
    try {
      if (confirm === "delete") { await delFn({ data: { id: target.id } }); await refresh(); toast.success("Comment deleted"); }
      else { await blockFn({ data: { userId: target.userId, blocked: true } }); await qc.invalidateQueries(); toast.success(`${first} blocked`); }
      setConfirm(null);
    } catch { setError(confirm === "delete" ? "Could not delete. Try again." : "Could not block. Try again."); }
    finally { setBusy(false); }
  };
  return (
    <>
    <NewSheet open={open && canComment} onOpenChange={onOpenChange} title="Comments">
      <div style={{ color: INK }}>
        {list.isLoading ? <div className="h-16 animate-pulse rounded-[12px] bg-[var(--new-control)]" /> : (list.data ?? []).length === 0 ? (
          <p className="py-2 text-[14px]" style={{ color: MUTED }}>No comments yet.</p>
        ) : (
          <ul className="-mr-[13px] max-h-[40vh] overflow-y-auto pr-[13px]">
            {(list.data ?? []).map((c) => <li key={c.id} className="flex items-start gap-2 py-2 text-[15px] leading-[1.4]">
              <span className="min-w-0 flex-1"><strong>{c.name}</strong> {c.body}</span>
              <button type="button" aria-label={c.mine ? "Options for your comment" : `Options for ${memberFirstName(c.name, null)}'s comment`} onClick={() => openMenu(c)}
                className="-my-[11px] -mr-[13px] flex size-11 shrink-0 items-center justify-center text-[var(--new-chevron)]"><MoreHorizontal size={18} /></button>
            </li>)}
          </ul>
        )}
        {canComment && (
          <>
          <div className="mt-3 flex items-center gap-2">
            <input value={text} onChange={(e) => { setText(e.target.value); words.clear(); }} maxLength={1000} placeholder="Add a comment" aria-label="Add a comment" aria-invalid={words.blocked || undefined} className="h-11 min-w-0 flex-1 rounded-full bg-[var(--new-control)] px-4 text-[16px] outline-none" style={blockedOutline(words.blocked)} />
            <button type="button" disabled={!text.trim() || busy || words.blocked} onClick={() => void send()} className="h-11 px-2 text-[15px] font-bold disabled:opacity-50" style={{ color: PURPLE }}>Post</button>
          </div>
          <BlockedWordsNote show={words.blocked} className="mt-2 px-1" />
          </>
        )}
      </div>
    </NewSheet>
    {layer && <>
    <NewSheet open={sheet === "menu"} onOpenChange={(o) => setSheet(o ? "menu" : null)} title="Comment options" hideTitle>
      {target && <>
        <p className="truncate border-b border-[var(--new-divider)] pb-[10px] pt-[2px] text-[13px]" style={{ color: MUTED }}><strong style={{ color: INK }}>{target.name}</strong> {target.body}</p>
        {target.mine
          ? <NewSheetRow destructive title="Delete comment" leading={<NewSheetMenuIcon><Trash2 className="text-[var(--new-destructive)]" /></NewSheetMenuIcon>} onClick={() => later(() => { setError(null); setConfirm("delete"); })} />
          : <>
            <NewSheetRow title="Report comment" subtitle="Tell us what's going on. We review every report within 24 hours." leading={<NewSheetMenuIcon><Flag /></NewSheetMenuIcon>} trailing={<NewSheetChevron />} onClick={() => { setReason(null); setDetails(""); setAlsoBlock(false); setSheet("report"); }} />
            {target.canDelete && <NewSheetRow destructive title="Delete comment" leading={<NewSheetMenuIcon><Trash2 className="text-[var(--new-destructive)]" /></NewSheetMenuIcon>} onClick={() => later(() => { setError(null); setConfirm("delete"); })} />}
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
    </>
  );
}
