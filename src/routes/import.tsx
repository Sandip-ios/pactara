import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ImportBody, ImportStats, ReelThumb } from "@/components/redesign/import/ImportCards";
import { ImportingScreen } from "@/components/redesign/import/ImportingScreen";
import { creatorCredit, importSummaryLine, isMealIdeas, isMultiDay, scaleImportResult, withRounds, type ImportView } from "@/lib/instagram-import";
import { setPendingInstagramImport } from "@/lib/pending-instagram-import";
import "@/components/shared-link-page.css";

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

function Wordmark() {
  return (
    <span className="text-[22px] font-black tracking-[-0.5px]" aria-label="Pactara">
      <span style={{ color: "#7C3AED" }}>P</span>
      <span style={{ color: "#1C1917" }}>actara</span>
    </span>
  );
}

function PublicImportPage() {
  const { url } = Route.useSearch();
  const navigate = useNavigate();
  const [auth, setAuth] = useState<"unknown" | "in" | "out">("unknown");
  const [view, setView] = useState<ImportView | null>(null);
  const [rounds, setRounds] = useState<Record<string, number>>({});

  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (data.session) void navigate({ to: "/import-reel", search: url ? { url } : {}, replace: true });
      setAuth(data.session ? "in" : "out");
    });
    return () => { alive = false; };
  }, [navigate, url]);

  if (auth !== "out") return <div className="imp-public" aria-busy />;
  if (!view) return <ImportingScreen url={url ?? ""} onDone={(done) => setView(done)} onClose={() => void navigate({ to: "/" })} />;

  const keepAnd = (to: "/signup" | "/login") => {
    setPendingInstagramImport(view.shortcode, rounds);
    void navigate({ to });
  };
  const credit = creatorCredit(view.creator);
  // A batch recipe is shown as one serving, which is what saving after signup stores.
  const shown = withRounds(scaleImportResult(view.result, 1), rounds);
  return (
    <div className="redesign-step3 shared-link-page imp-public">
      <header className="imp-public-head"><Wordmark /></header>
      <div className="imp-public-intro">
        <ReelThumb path={view.thumbnailUrl} width={84} height={128} radius={14} play />
        <div className="min-w-0 flex-1">
          {credit && <p className="imp-kicker">FROM {credit.toUpperCase()}</p>}
          <h1>{view.result.title}</h1>
          <p className="imp-line">{importSummaryLine(shown)}</p>
        </div>
      </div>
      <div className="px-4">
        <ImportStats result={shown} />
        <ImportBody result={shown} onRounds={(id, n) => setRounds((r) => ({ ...r, [id]: n }))} />
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col px-4 pt-[14px]" style={{ background: "linear-gradient(180deg, rgba(245,242,238,0) 0%, #F5F2EE 30%)", paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
        <button type="button" className="imp-primary" style={{ boxShadow: "0 8px 20px rgba(109,40,217,.3)" }} onClick={() => keepAnd("/signup")}>{isMultiDay(view.result) || isMealIdeas(view.result) ? "Create account to save them" : "Create account to save it"}</button>
        <button type="button" className="imp-secondary" onClick={() => keepAnd("/login")}>Already have an account? Log in</button>
      </div>
    </div>
  );
}
