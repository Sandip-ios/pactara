import { CommentsSheet } from "@/components/feed/CommentsSheet";

/** Library post comments use the same sheet as check-in comments (likes, replies, media, ••• menu). */
export function PostCommentsSheet({ postId, open, onOpenChange, canComment, ownPost, authorName }: {
  postId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  canComment: boolean;
  ownPost: boolean;
  authorName?: string;
}) {
  return (
    <CommentsSheet
      social
      open={open && canComment}
      onOpenChange={onOpenChange}
      postId={postId}
      groupId=""
      authorFirstName={(authorName || "").split(" ")[0] || "them"}
      ownPost={ownPost}
      unreadAtOpen={0}
      fallbackCount={0}
      highlightCommentId={null}
    />
  );
}
