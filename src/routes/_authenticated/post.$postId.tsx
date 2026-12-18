import { createFileRoute } from "@tanstack/react-router";
import { NewOnly } from "@/components/redesign/post/NewOnly";
import { NewOwnPost } from "@/components/redesign/post/NewOwnPost";
import { PostPageSkeleton } from "@/components/redesign/post/PostPageSkeleton";

/** `from` is the screen the post was opened on (see src/lib/post-back.ts). */
type PostSearch = { from?: string; comments?: string | number; comment?: string | number };
const scalar = (v: unknown): v is string | number => typeof v === "string" || typeof v === "number";

export const Route = createFileRoute("/_authenticated/post/$postId")({
  head: () => ({ meta: [{ title: "Post · Pactara" }, { name: "description", content: "A photo or video post on Pactara." }, { property: "og:title", content: "Post · Pactara" }, { property: "og:description", content: "A photo or video post on Pactara." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  validateSearch: (s: Record<string, unknown>): PostSearch => {
    const out: PostSearch = {};
    if (typeof s["from"] === "string") out.from = s["from"];
    if (scalar(s["comments"])) out.comments = s["comments"];
    if (scalar(s["comment"])) out.comment = s["comment"];
    return out;
  },
  component: Page,
});
function Page() {
  const { postId } = Route.useParams();
  return <NewOnly fallback={<PostPageSkeleton />}><NewOwnPost postId={postId} /></NewOnly>;
}
