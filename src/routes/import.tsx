import { createFileRoute } from "@tanstack/react-router";
import { PublicImport } from "@/components/redesign/import/PublicImport";

/**
 * Public import page: /import?url=<reel link>. Runs the same import signed
 * out, shows the whole workout or meal, and keeps it for after signup or
 * login. Signed-in members go straight to the in-app import.
 */
export const Route = createFileRoute("/import")({
  validateSearch: (search: Record<string, unknown>): { url?: string } => (typeof search["url"] === "string" ? { url: search["url"].slice(0, 500) } : {}),
  head: () => ({
    meta: [
      { title: "Import from Instagram · Pactara" },
      { name: "description", content: "Turn an Instagram reel into a workout or meal you can save on Pactara." },
      { property: "og:title", content: "Import from Instagram · Pactara" },
      { property: "og:description", content: "Turn an Instagram reel into a workout or meal you can save on Pactara." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PublicImportPage,
});

function PublicImportPage() {
  const { url } = Route.useSearch();
  return <PublicImport {...(url ? { url } : {})} />;
}
