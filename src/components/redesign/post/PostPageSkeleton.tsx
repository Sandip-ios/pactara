import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { PostTopBar } from "./PostBits";
import { usePostBack } from "./use-post-back";

/** The post page's own shape while the post (or the app version) is still loading. */
export function PostPageSkeleton() {
  useHideBottomTabs(true, false);
  const back = usePostBack();
  return (
    <div className="redesign-step3 fixed inset-0 overflow-hidden bg-white" aria-busy="true" data-testid="post-skeleton">
      <PostTopBar title="Posts" left={<Button variant="ghost" aria-label="Back" onClick={back} className="new-profile-menu-button"><ChevronLeft size={22} /></Button>} />
      <div className="flex items-center gap-2.5 px-4 pb-3" aria-hidden>
        <div className="size-9 shrink-0 rounded-full bg-[var(--new-control)]" />
        <div className="min-w-0 flex-1">
          <div className="h-3.5 w-28 rounded-full bg-[var(--new-control)]" />
          <div className="mt-1.5 h-3 w-40 rounded-full bg-[var(--new-control)]" />
        </div>
      </div>
      <div className="w-full bg-[var(--new-control)]" style={{ aspectRatio: "3 / 4" }} aria-hidden />
      <div className="px-4 pt-3" aria-hidden>
        <div className="h-3.5 w-3/5 rounded-full bg-[var(--new-control)]" />
      </div>
    </div>
  );
}
