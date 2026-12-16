import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Image as ImageIcon } from "lucide-react";
import { getMyGroupStatus } from "@/lib/groups.functions";
import { openCreateSheet } from "@/lib/create-sheet";
import { resetDraft } from "@/lib/post-draft";
import { NewAvatarFallback } from "../NewAvatarFallback";

/** New Home, Following: opens the same Create sheet as the + tab; the photo icon goes straight to the picker. */
export function WhatsOnYourMindRow() {
  const navigate = useNavigate();
  // Same cache entry the bottom tabs read for the profile photo.
  const { data: status } = useQuery({ queryKey: ["my-group-status"], queryFn: () => getMyGroupStatus(), staleTime: 60_000 });
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1 pl-4 pr-2 pt-3">
      <button type="button" onClick={openCreateSheet} className="flex min-h-11 min-w-0 items-center gap-3 text-left">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full" style={{ background: "#E4DAFB", color: "#F8F5FF" }}>
          {status?.avatarUrl ? <img src={status.avatarUrl} alt="" className="h-full w-full object-cover" /> : <NewAvatarFallback />}
        </span>
        <span className="truncate text-[17px] text-[var(--new-ink)]">What's on your mind?</span>
      </button>
      <button
        type="button"
        aria-label="Post a photo or video"
        onClick={() => {
          resetDraft();
          void navigate({ to: "/post/new" });
        }}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
        style={{ color: "#16A34A" }}
      >
        <ImageIcon size={24} aria-hidden />
      </button>
    </div>
  );
}
