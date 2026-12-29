import { createFileRoute } from "@tanstack/react-router";
import { SharedLinkUnavailable } from "@/components/redesign/import/SharedLinkUnavailable";
import { PublicImport } from "@/components/redesign/import/PublicImport";
import { isShortcode } from "@/lib/instagram-import";
import { getImportPreview } from "@/lib/meal-share.functions";
import { importHead, reelUrlOf } from "@/lib/meal-share";

/**
 * A shared Instagram import: /i/<shortcode> shows what /import?url=<that
 * reel> shows, from the import already stored. The loader only feeds the link
 * preview; it never imports anything.
 */
export const Route = createFileRoute("/i/$shortcode")({
  loader: ({ params }) => getImportPreview({ data: { shortcode: params.shortcode.slice(0, 100) } }),
  head: ({ params, loaderData }) => importHead(params.shortcode, loaderData, isShortcode(params.shortcode)),
  component: SharedImportPage,
});

function SharedImportPage() {
  const { shortcode } = Route.useParams();
  return isShortcode(shortcode) ? <PublicImport key={shortcode} url={reelUrlOf(shortcode)} /> : <SharedLinkUnavailable />;
}
