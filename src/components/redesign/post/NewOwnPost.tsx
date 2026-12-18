import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SafetyActions } from "@/components/safety/SafetyActions";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { getSocialPost, toggleSocialPostCheer } from "@/lib/posts.functions";
import { FeedCardActions, useLibraryFirstComment } from "../FeedCardActions";
import { CheerMedia } from "../CheerFlame";
import { hapticLight } from "@/lib/native";
import { useFeedSave } from "../use-feed-save";
import { clock } from "@/components/TimelineCard";
import { newToast } from "../new-toast";
import { CrewAvatar } from "../CrewAvatars";
import { PostCarousel, PostWorkoutCard, INK, MUTED, PostTopBar } from "./PostBits";
import { OwnPostMenu } from "./OwnPostMenu";
import { postSubline } from "@/lib/social-post-subline";
import { postCommentsVisible } from "@/lib/post-audience";
import { PostSubline } from "./PostTags";
import { useRemoveMe } from "./use-remove-me";
import { PostMealCard } from "./PostSections";
import { PostCommentsSheet } from "./PostComments";
import { PostPageSkeleton } from "./PostPageSkeleton";
import { usePostBack } from "./use-post-back";
import { cachedPost } from "@/lib/post-cache";

/** One post: carousel, caption, workout and the owner's exact canvas menu. */
export function NewOwnPost({ postId }: { postId: string }) {
  useHideBottomTabs(true);
  const qc = useQueryClient();
  const { data: post, isLoading } = useQuery({ queryKey: ["social-post", postId], queryFn: () => getSocialPost({ data: { id: postId } }),
    // Drawn at once from the feed or grid that already loaded this post; the fresh copy replaces it.
    placeholderData: () => cachedPost((f) => qc.getQueriesData(f), postId) });
  const cheerFn = useServerFn(toggleSocialPostCheer);
  const [cheerOverride, setCheerOverride] = useState<boolean | null>(null);
  const [menu, setMenu] = useState(false);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const openComments = useRouterState({ select: (st) => new URLSearchParams(st.location.searchStr).get("comments") === "1" });
  const [comments, setComments] = useState(openComments);
  const canComment = !!post && postCommentsVisible(post);
  const preview = useLibraryFirstComment(postId, post?.comments ?? 0, canComment);
  const save = useFeedSave("post", postId, post?.savedByMe);
  const remove = useRemoveMe(post ?? null);
  const back = usePostBack();

  if (isLoading) return <PostPageSkeleton />;
  if (!post) return (
    <div className="fixed inset-0 bg-white">
      <PostTopBar title="Posts" left={<Button variant="ghost" aria-label="Back" onClick={back} className="new-profile-menu-button"><ChevronLeft size={22} /></Button>} />
      <p className="px-6 pt-10 text-center text-[15px]" style={{ color: MUTED }}>This post isn't available.</p>
    </div>
  );

  const cheered = cheerOverride ?? post.cheeredByMe;
  const cheerCount = Math.max(0, post.cheers + Number(cheered) - Number(post.cheeredByMe));
  const toggleCheer = async () => {
    const next = !cheered;
    if (next) void hapticLight();
    setCheerOverride(next);
    try {
      await cheerFn({ data: { id: post.id, on: next } });
      await qc.invalidateQueries({ queryKey: ["social-post", post.id] });
      setCheerOverride(null);
      void qc.invalidateQueries({ queryKey: ["home-social-posts"] });
      void qc.invalidateQueries({ queryKey: ["crew-social-posts"] });
      void qc.invalidateQueries({ queryKey: ["my-social-posts"] });
      void qc.invalidateQueries({ queryKey: ["member-social-posts"] });
    } catch { setCheerOverride(!next); newToast("Couldn't cheer. Try again."); }
  };

  return (
    <div className="redesign-step3 fixed inset-0 overflow-y-auto bg-white pb-[calc(32px+env(safe-area-inset-bottom))]" style={{ color: INK }} data-scroll-root>
      <PostTopBar
        title="Posts"
        left={<Button variant="ghost" aria-label="Back" onClick={back} className="new-profile-menu-button"><ChevronLeft size={22} /></Button>}
        right={post.isMine ? <button type="button" aria-label="Post options" onClick={() => setMenu(true)} className="flex h-11 w-11 items-center justify-center"><MoreHorizontal size={22} /></button> : (
          <span className="[&>button]:h-11! [&>button]:w-11! [&>button]:min-w-11! [&>button]:bg-transparent! [&>button]:p-0 [&>button>svg]:size-[22px]!">
            <SafetyActions target={{ userId: post.author.id, name: post.author.name, avatarUrl: post.author.avatarUrl, avatarColor: post.author.avatarColor, groupId: post.viewerCrews[0]?.id ?? "", type: "post", targetId: post.id, update: true, removeMe: remove.canRemove ? remove.run : undefined }} />
          </span>
        )}
      />
      <div className="flex items-center gap-2.5 px-4 pb-3">
        <CrewAvatar member={post.author} size={36} />
        <div className="min-w-0">
          <div className="truncate text-[15px] font-bold">{post.isMine ? "You" : post.author.name}</div>
          <PostSubline post={remove.post ?? post} viewerId={remove.viewerId} rest={postSubline(post.audience, post.viewerCrews, clock(post.createdAt))} />
        </div>
      </div>
      <CheerMedia cheered={cheered} cheer={() => void toggleCheer()}><PostCarousel items={post.items} onIndexChange={setCarouselIndex} /></CheerMedia>
      {post.caption && <p className="whitespace-pre-wrap break-words px-4 pt-3 text-[15px]" style={{ lineHeight: 1.4 }}>{post.caption}</p>}
      {post.workout && <PostWorkoutCard workout={post.workout} isMine={post.isMine} postId={post.id} author={null} />}
      {post.meal && <PostMealCard meal={post.meal} isMine={post.isMine} postId={post.id} />}
      <div className="pt-1.5">
        <FeedCardActions cheer={() => void toggleCheer()} cheered={cheered} cheers={cheerCount} comments={post.comments} openComments={() => setComments(true)} cheerList={{ kind: "post", id: post.id }} preview={preview} canComment={canComment}
          save={post.isMine ? { ...save, toggle: () => void save.toggle(), count: post.saves + Number(save.saved) - Number(post.savedByMe) } : { ...save, toggle: () => void save.toggle() }} carousel={post.items.length > 1 ? { count: post.items.length, index: carouselIndex } : undefined} />
      </div>

      {post.isMine && <OwnPostMenu post={post} open={menu} onOpenChange={setMenu} onDeleted={back} />}
      <PostCommentsSheet postId={post.id} open={comments} onOpenChange={setComments} canComment={canComment} ownPost />
    </div>
  );
}
