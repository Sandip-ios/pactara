/** Who hears about a new comment on a library post, mirroring check-in comments: the post owner, and the parent comment's author for a reply. */
export type SocialCommentRecipient = { userId: string; kind: "comment" | "reply" };

export function socialCommentRecipients(input: {
  actorId: string;
  ownerId: string | null;
  parentAuthorId: string | null;
  blocked: ReadonlySet<string>;
}): SocialCommentRecipient[] {
  const out: SocialCommentRecipient[] = [];
  const ok = (id: string | null): id is string => !!id && id !== input.actorId && !input.blocked.has(id);
  // A reply to the owner's own comment reads as a reply, like check-ins.
  if (ok(input.parentAuthorId)) out.push({ userId: input.parentAuthorId, kind: "reply" });
  if (ok(input.ownerId) && input.ownerId !== input.parentAuthorId) out.push({ userId: input.ownerId, kind: "comment" });
  return out;
}

/** Activity line for a library-post comment row. */
export function socialCommentActivityText(kind: "comment" | "reply"): string {
  return kind === "reply" ? "replied to your comment" : "commented on your post";
}

/** Tap target: the post with its comments sheet open. */
export function socialCommentUrl(postId: string, commentId?: string | null): string {
  const p = new URLSearchParams({ comments: "1" });
  if (commentId) p.set("comment", commentId);
  return `/post/${encodeURIComponent(postId)}?${p.toString()}`;
}
