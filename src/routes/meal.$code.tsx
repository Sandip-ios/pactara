import { Fragment, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronLeft } from "lucide-react";
import { ReelThumb } from "@/components/redesign/import/ImportCards";
import { Wordmark } from "@/components/redesign/import/PublicImport";
import { SharedLinkUnavailable, useSignedIn } from "@/components/redesign/import/SharedLinkUnavailable";
import { newToast } from "@/components/redesign/new-toast";
import { sectionEmoji } from "@/lib/instagram-import";
import { mealFoodCount, mealHead, mealTiles } from "@/lib/meal-share";
import { getSharedMeal, getSharedMealStatus, saveSharedMeal } from "@/lib/meal-share.functions";
import { setPendingSharedMeal } from "@/lib/pending-shared-meal";
import { useBack } from "@/lib/use-back";
import { useOpenAtTop } from "@/lib/use-open-at-top";
import "@/components/shared-link-page.css";
import "@/components/redesign/import/import.css";

/** A shared meal, as it is right now. Works signed in and out. */
export const Route = createFileRoute("/meal/$code")({
  loader: ({ params }) => getSharedMeal({ data: { code: params.code.slice(0, 100) } }),
  head: ({ params, loaderData }) => mealHead(params.code, loaderData),
  component: SharedMealPage,
});

function SharedMealPage() {
  const { code } = Route.useParams();
  const meal = Route.useLoaderData();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const statusFn = useServerFn(getSharedMealStatus);
  const saveFn = useServerFn(saveSharedMeal);
  const auth = useSignedIn();
  const back = useBack({ to: "/home" });
  const scrollRef = useOpenAtTop<HTMLDivElement>();
  const [saving, setSaving] = useState(false);
  const statusKey = ["shared-meal-status", code];
  const status = useQuery({ queryKey: statusKey, queryFn: () => statusFn({ data: { code } }), enabled: auth === "in" && !!meal, staleTime: 0 });

  if (!meal) return <SharedLinkUnavailable />;

  // A member's age is known only once their account has answered, so until then the numbers keep their place without being shown.
  const under18 = status.data?.under18 === true;
  const numbers = auth === "out" || status.data?.under18 === false;
  const tiles = under18 ? [] : mealTiles(meal.totals);
  const sectioned = meal.sections.some((s) => s.section);

  const keepAnd = (to: "/signup" | "/login") => {
    setPendingSharedMeal(code);
    void navigate({ to });
  };
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await saveFn({ data: { code } });
      if (res.status === "missing") {
        newToast("This link isn't available anymore.");
        return;
      }
      for (const key of [["my-meals"], ["profile-meals"]]) void qc.invalidateQueries({ queryKey: key });
      await qc.invalidateQueries({ queryKey: statusKey });
    } catch {
      newToast("Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };
  const openMeals = () => void navigate({ to: "/profile", search: { tab: "meals" } });
  const here = status.data?.isOwner || status.data?.savedId;

  return (
    <div ref={scrollRef} className="redesign-step3 shared-link-page imp-public fixed inset-0 overflow-y-auto" data-scroll-root>
      <header className="imp-public-head min-h-[44px]">
        {auth === "in" ? <button type="button" aria-label="Back" onClick={back} className="imp-x -ml-1"><ChevronLeft size={22} /></button> : <Wordmark />}
      </header>
      {meal.reel ? (
        <div className="imp-public-intro">
          <ReelThumb path={meal.reel.cover} width={84} height={128} radius={14} play />
          <div className="min-w-0 flex-1">
            {meal.reel.credit && <p className="imp-kicker break-words">FROM {meal.reel.credit.toUpperCase()}</p>}
            <h1 className="break-words">{meal.name}</h1>
            <p className="imp-line">{mealFoodCount(meal.sections)}</p>
            <a href={meal.reel.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-[14px] font-bold text-[var(--new-purple-text)]">View reel</a>
          </div>
        </div>
      ) : (
        <div className="px-5 pb-1 pt-5">
          {meal.ownerFirstName && <p className="imp-kicker is-shared">SHARED BY {meal.ownerFirstName.toUpperCase()}</p>}
          <h1 className="mt-1 break-words text-[28px] font-extrabold leading-[1.15] tracking-[-0.6px]">{meal.name}</h1>
        </div>
      )}
      <div className="px-4">
        {tiles.length > 0 && (
          <div className="imp-stats" style={{ gridTemplateColumns: `repeat(${tiles.length},minmax(0,1fr))` }}>
            {tiles.map((t) => <div key={t.label}><b>{numbers ? t.value : "\u00a0"}</b><span>{t.label}</span></div>)}
          </div>
        )}
        <section className="imp-card">
          <h2>What's in it</h2>
          <ul className="imp-foods">
            {meal.sections.map((s, si) => (
              <Fragment key={si}>
                {sectioned && (
                  <li className="imp-section">
                    <span><span aria-hidden>{sectionEmoji(s.section)}</span> {(s.section ?? "Other").toUpperCase()}</span>
                    {numbers && s.calories != null && <small>{s.calories.toLocaleString("en-US")} cal</small>}
                  </li>
                )}
                {s.items.map((f, i) => (
                  <li key={i}>
                    <span className="min-w-0 break-words">{f.name}{f.note && <small className="mt-1 block text-[12px] text-[var(--new-muted)]">{f.note}</small>}</span>
                    <strong>{f.amount}</strong>
                  </li>
                ))}
              </Fragment>
            ))}
          </ul>
        </section>
      </div>
      {auth !== "unknown" && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col px-4 pt-[14px]" style={{ background: "linear-gradient(180deg, rgba(245,242,238,0) 0%, #F5F2EE 30%)", paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
          {auth === "out" ? (
            <>
              <button type="button" className="imp-primary is-raised" onClick={() => keepAnd("/signup")}>Create account to save it</button>
              <button type="button" className="imp-secondary" onClick={() => keepAnd("/login")}>Already have an account? Log in</button>
            </>
          ) : here && status.data?.newVersion === false ? (
            // Classic has no Meals screen to open, so this only says where the meal is.
            <p className="py-3 text-center text-[15px] font-bold text-[var(--new-purple-text)]">Saved. You'll find it in Meals in the new version.</p>
          ) : status.data?.isOwner ? (
            <button type="button" className="imp-primary is-raised" onClick={openMeals}>Open in Meals</button>
          ) : status.data?.savedId ? (
            <button type="button" className="imp-primary is-saved" onClick={openMeals}><Check size={18} aria-hidden />Saved · Open in Meals</button>
          ) : (
            <button type="button" className="imp-primary is-raised" disabled={saving || status.isPending} onClick={() => void save()}>{saving ? "Saving…" : "Save to my meals"}</button>
          )}
        </div>
      )}
    </div>
  );
}
