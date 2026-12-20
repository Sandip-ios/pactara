import { createFileRoute } from "@tanstack/react-router";
import { ImportFlow } from "@/components/redesign/import/ImportFlow";

/** Import from Instagram (signed in): /import-reel?url=<reel link>. Opened from Create › Import from Instagram. */
export const Route = createFileRoute("/_authenticated/import-reel")({
  validateSearch: (search: Record<string, unknown>): { url?: string } => (typeof search["url"] === "string" ? { url: search["url"].slice(0, 500) } : {}),
  head: () => ({ meta: [{ title: "Import from Instagram · Pactara" }, { name: "robots", content: "noindex" }] }),
  component: ImportReelPage,
});

function ImportReelPage() {
  const { url } = Route.useSearch();
  return <ImportFlow key={url ?? ""} url={url ?? ""} />;
}
