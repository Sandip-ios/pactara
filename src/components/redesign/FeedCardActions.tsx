import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bookmark, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { commentsQueryOptions, socialCommentsQueryOptions, type CommentScope } from "@/components/feed/CommentsSheet";
import { firstVisibleComment, type CommentPreview } from "@/lib/first-comment";
import { canOpenCheers, cheerCountLabel, type CheerTarget } from "@/lib/cheers-list";
import { CheersSheet } from "./CheersSheet";
import { CheerFlameBurst, type CheerPopHandle } from "./CheerFlame";
import { afterNextPaint } from "@/lib/cheer-flame-motion";

export function useCheckInFirstComment(postId: string, count: number, scope: CommentScope = null) {
  const query = useQuery({ ...commentsQueryOptions(postId, scope), enabled: count > 0 });
  return count > 0 ? firstVisibleComment((query.data?.comments ?? []).map(c => ({ id: c.id, userId: c.userId, name: c.authorName, body: c.body, at: c.createdAt }))) : null;
}

export function useLibraryFirstComment(postId: string, count: number, allowed: boolean) {
  const query = useQuery({ ...socialCommentsQueryOptions(postId), enabled: allowed && count > 0 });
  // The authenticated comment read excludes blocked pairs before returning rows.
  return allowed && count > 0 ? firstVisibleComment((query.data?.comments ?? []).map(c => ({ id: c.id, userId: c.userId, name: c.isMine ? "You" : c.authorName, body: c.body, at: c.createdAt }))) : null;
}

/** New-only shared card actions. The flame cheers and its count opens the Cheers list; comments and their count share one tap target. */
export function FeedCardActions({ cheer, cheered, cheers, comments, openComments, prefetchComments, cheerList, preview, canComment = true, save, carousel }: {
  cheer?: (() => void) | undefined;
  cheered: boolean;
  cheers: number;
  comments: number;
  openComments: () => void;
  prefetchComments?: (() => void) | undefined;
  /** What the count opens the Cheers list for; without it the count is plain text. */
  cheerList?: CheerTarget | null | undefined;
  preview: CommentPreview | null;
  canComment?: boolean;
  /** Bookmark at the far right; filled when saved. */
  save?: { saved: boolean; toggle: () => void; count?: number } | undefined;
  /** Multi-photo position, centered in this row instead of taking a separate row. */
  carousel?: { count: number; index: number } | undefined;
}) {
  const visiblePreview = canComment ? preview : null;
  const [cheersOpen, setCheersOpen] = useState(false);
  const [cheersMounted, setCheersMounted] = useState(false);
  const listable = canOpenCheers(cheers, cheerList);
  const pop = useRef<CheerPopHandle | null>(null);
  // Adding a cheer: start the pop first, then cheer once that frame is out. Removing one is immediate.
  const onCheer = () => {
    if (!cheer) return;
    if (cheered) { cheer(); return; }
    pop.current?.play();
    afterNextPaint(cheer);
  };
  const hit = "relative h-[22px] min-h-0 min-w-0 rounded-none p-0 after:absolute after:-inset-y-[11px] after:content-[''] hover:bg-transparent";
  return <>
    <div className={`relative flex items-center gap-4 px-3.5 pt-2.5 text-[var(--new-ink-deep)] ${visiblePreview ? "pb-2.5" : "pb-3"}`}>
      {cheer && <span className="flex items-center gap-[5px]">
        <Button variant="ghost" aria-label="Cheer" aria-pressed={cheered} onPointerDown={() => { if (!cheered) pop.current?.arm(); }} onClick={onCheer} className={`${hit} ${cheers > 0 ? "after:-left-[11px] after:-right-[2.5px]" : "after:left-1/2 after:w-full after:min-w-11 after:-translate-x-1/2"}`}>
          <CheerFlameBurst cheered={cheered} handle={pop} />
        </Button>
        {cheers > 0 && (listable
          ? <Button variant="ghost" aria-label={cheerCountLabel(cheers)} aria-haspopup="dialog" onClick={() => { setCheersMounted(true); setCheersOpen(true); }} className={`${hit} text-[14px] font-bold tabular-nums text-[var(--new-ink-deep)] after:-left-[2.5px] after:-right-2`}>{cheers}</Button>
          : <span className="text-[14px] font-bold tabular-nums text-[var(--new-ink-deep)]">{cheers}</span>)}
      </span>}
      {canComment && <Button variant="ghost" aria-label="Comments" onClick={openComments} onPointerDown={prefetchComments} className="relative h-[22px] min-h-0 min-w-0 justify-start gap-[5px] rounded-none p-0 text-[var(--new-ink-deep)] after:absolute after:-inset-y-[11px] after:left-1/2 after:w-full after:min-w-11 after:-translate-x-1/2 after:content-[''] hover:bg-transparent">
        <MessageCircle className="!size-[22px]" strokeWidth={2} aria-hidden />
        {comments > 0 && <span className="text-[14px] font-bold tabular-nums">{comments}</span>}
      </Button>}
      {carousel && carousel.count > 1 && (
        <div className="pointer-events-none absolute left-1/2 top-[21px] flex -translate-x-1/2 -translate-y-1/2 gap-1.5" aria-hidden data-feed-carousel-dots data-testid="feed-carousel-dots">
          {Array.from({ length: carousel.count }, (_, i) => <span key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: i === carousel.index ? "#7C3AED" : "#D6D3D1" }} />)}
        </div>
      )}
      {save && <Button variant="ghost" aria-label={save.saved ? "Saved" : "Save"} aria-pressed={save.saved} onClick={save.toggle} className={`relative h-[22px] min-h-0 min-w-0 shrink-0 rounded-none p-0 text-[#141218] after:absolute after:-inset-y-[11px] after:left-1/2 after:w-full after:min-w-11 after:-translate-x-1/2 after:content-[''] ml-auto hover:bg-transparent`}>
        <Bookmark className="!size-[22px]" strokeWidth={2} fill={save.saved ? "currentColor" : "none"} aria-hidden />
      </Button>}
      {save?.count !== undefined && <span className="-ml-2.5 shrink-0 text-[13px] tabular-nums text-[var(--new-muted)]">{save.count} saved</span>}
    </div>
    {visiblePreview && <div className="px-3.5 pb-3 text-[14px] leading-[1.4] text-[var(--new-ink-deep)]">
      <Button variant="ghost" aria-label={`Comments: ${visiblePreview.name} ${visiblePreview.body}`} onClick={openComments} className="relative block h-auto min-h-0 w-full rounded-none p-0 text-left text-[14px] font-normal leading-[1.4] after:absolute after:inset-x-0 after:top-1/2 after:min-h-11 after:h-full after:-translate-y-1/2 after:content-[''] hover:bg-transparent">
        <span className="block truncate"><b className="font-bold">{visiblePreview.name.split(" ")[0]}</b> {visiblePreview.body}</span>
      </Button>
    </div>}
    {cheersMounted && cheerList && <CheersSheet open={cheersOpen} onOpenChange={setCheersOpen} target={cheerList} />}
  </>;
}