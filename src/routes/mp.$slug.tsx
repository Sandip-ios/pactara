import "@/components/shared-link-page.css";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Utensils } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { W } from "@/components/workout/WorkoutBits";
import { Chip, Tile } from "@/components/redesign/NewMealPlan";
import { NewStatBox } from "@/components/redesign/NewStatBox";
import { MEAL_DIETS, MEAL_GOALS } from "@/lib/meal-quiz";
import { DIET_EMOJI, cap, fmtNum } from "@/lib/meal-plans/plan-view";
import { getPublicMealPlan } from "@/lib/meal-plans/public-meal-plan.functions";
import { mealPlanShareTitle } from "@/lib/meal-plans/public-meal-plan";
import { SHARE_ORIGIN } from "@/lib/workout-share";
import { setPendingSharedMealPlan } from "@/lib/pending-shared-meal-plan";

const INK = "#1C1917";
const G700 = "#44403C";
const MUTED = "#78716C";
const PURPLE = "#7C3AED";
const PURPLE_TEXT = "#6D28D9";
const PAGE = "#F5F2EC";
const FONT = "Inter, system-ui, sans-serif";
const SHADOW_CTA = "0 8px 20px rgba(109,40,217,.3)";
const HERO = "linear-gradient(160deg, #DCFCE7 0%, #FEF3C7 100%)";
const label = (list: { value: string; label: string }[], v: string) => list.find((x) => x.value === v)?.label ?? cap(v);

export const Route = createFileRoute("/mp/$slug")({
  validateSearch: (s: Record<string, unknown>): { from?: string } => (typeof s["from"] === "string" ? { from: s["from"] } : {}),
  loaderDeps: ({ search }) => ({ from: search.from ?? null }),
  loader: ({ params, deps }) => getPublicMealPlan({ data: { slug: params.slug, from: deps.from } }),
  head: ({ params, loaderData }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: "Meal plan not available · Pactara" },
          { name: "description", content: "This meal plan isn't available on Pactara." },
          { property: "og:title", content: "Meal plan not available · Pactara" },
          { property: "og:description", content: "This meal plan isn't available on Pactara." },
          { property: "og:type", content: "website" },
          { name: "twitter:card", content: "summary" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const url = `${SHARE_ORIGIN}/mp/${params.slug}`;
    const title = mealPlanShareTitle(loaderData.name);
    const image = `${SHARE_ORIGIN}/api/public/og/meal-plan/${params.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: loaderData.summary },
        { property: "og:title", content: title },
        { property: "og:description", content: loaderData.summary },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { property: "og:image", content: image },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { property: "og:image:alt", content: `${loaderData.name}, a Pactara meal plan` },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: loaderData.summary },
        { name: "twitter:image", content: image },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: SharedMealPlanPage,
});

type Auth = "unknown" | "in" | "out";

function Wordmark() {
  return (
    <span className="text-[22px] font-black tracking-[-0.5px]" aria-label="Pactara">
      <span style={{ color: PURPLE }}>P</span>
      <span style={{ color: INK }}>actara</span>
    </span>
  );
}

function SharedMealPlanPage() {
  const { slug } = Route.useParams();
  const plan = Route.useLoaderData();
  const navigate = useNavigate();
  const [auth, setAuth] = useState<Auth>("unknown");

  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const signedIn = !!data.session;
      setAuth(signedIn ? "in" : "out");
      // Signed in: Home opens the plan once meal plans are confirmed on for this member.
      if (signedIn && plan) {
        setPendingSharedMealPlan(plan.slug);
        void navigate({ to: "/home", replace: true });
      }
    });
    return () => {
      alive = false;
    };
  }, [navigate, plan]);

  const keepAnd = (to: "/signup" | "/login") => {
    setPendingSharedMealPlan(slug);
    void navigate({ to });
  };

  if (!plan) {
    return (
      <div className="shared-link-page fixed inset-0 overflow-y-auto" style={{ background: W.bg, color: W.ink, fontFamily: FONT }} data-scroll-root>
        <header className="sticky top-0 z-10 flex items-center justify-between px-4 pb-2 pt-[calc(env(safe-area-inset-top)+10px)]" style={{ background: W.bg }}>
          <span className="text-[22px] font-black tracking-[-0.5px]" aria-label="Pactara">
            <span style={{ color: W.purple }}>P</span>
            <span style={{ color: W.ink }}>actara</span>
          </span>
          {auth === "out" && (
            <button type="button" onClick={() => void navigate({ to: "/login" })} className="flex h-11 items-center px-2 text-[15px] font-bold" style={{ color: W.violet }}>
              Sign in
            </button>
          )}
        </header>
        {auth !== "unknown" && <>
          <main className="pb-[calc(130px+env(safe-area-inset-bottom))]">
            <div className="px-[30px] pt-[90px] text-center">
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-full" style={{ background: "#EDE4FF", color: W.purple }} aria-hidden><Utensils size={28} /></span>
              <h1 className="mt-4 text-[22px] font-extrabold">This meal plan isn't available</h1>
              <p className="mt-2 text-[15px] leading-[1.45]" style={{ color: W.stone }}>It may have been taken down. Pactara has other free plans to try.</p>
            </div>
          </main>
          <div className="fixed inset-x-0 bottom-0 px-4 pb-[calc(30px+env(safe-area-inset-bottom))] pt-[14px]" style={{ background: "linear-gradient(180deg,rgba(245,242,238,0),#F5F2EE 28%)" }}>
            {auth === "in" ? (
              <Link to="/home" className="flex h-[52px] w-full items-center justify-center rounded-[26px] text-[16px] font-bold text-white" style={{ background: W.purple, boxShadow: SHADOW_CTA }}>
                Go to Home
              </Link>
            ) : (
              <>
                <button type="button" onClick={() => void navigate({ to: "/signup" })} className="flex h-[52px] w-full items-center justify-center rounded-[26px] text-[16px] font-bold text-white" style={{ background: W.purple, boxShadow: SHADOW_CTA }}>
                  Join free
                </button>
                <p className="mt-2 text-center text-[12px]" style={{ color: W.muted }}>Free workout and meal plans on Pactara.</p>
              </>
            )}
          </div>
        </>}
      </div>
    );
  }

  const header = (
    <header className="relative z-10 flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+10px)]">
      <Wordmark />
      {auth === "out" && (
        <button type="button" onClick={() => keepAnd("/login")} className="flex h-11 items-center px-2 text-[15px] font-bold" style={{ color: PURPLE_TEXT }}>
          Sign in
        </button>
      )}
    </header>
  );

  // Until the session check settles: background and header only.
  if (auth !== "out") {
    return <div className="shared-link-page min-h-[100dvh] w-full" style={{ background: PAGE, fontFamily: FONT, color: INK }}><div style={{ background: HERO }} className="pb-4">{header}</div></div>;
  }

  return (
    <div className="shared-link-page min-h-[100dvh] w-full" style={{ background: PAGE, color: INK, fontFamily: FONT }}>
      <div className="relative flex min-h-[300px] flex-col justify-between overflow-hidden" style={{ background: HERO }}>
        {header}
        <span className="absolute right-6 text-[72px] leading-none" style={{ top: "calc(env(safe-area-inset-top) + 60px)" }} aria-hidden>
          {DIET_EMOJI[plan.primaryDiet] ?? "🥗"}
        </span>
        <div className="relative flex flex-col gap-1 px-5 pb-5 pt-16">
          {plan.sharerFirstName && (
            <span className="text-[15px] font-semibold" style={{ color: G700 }}>{plan.sharerFirstName} shared a meal plan with you</span>
          )}
          <h1 className="text-[30px] font-extrabold leading-tight tracking-[-0.5px]">{plan.name}</h1>
          <div className="text-[15px] font-semibold" style={{ color: G700 }}>{`${plan.weeks} weeks · 3 meals and 2 snacks a day`}</div>
        </div>
      </div>

      <section className="flex flex-col gap-3 bg-white px-5 pb-5 pt-5">
        <span className="text-[12px] font-extrabold uppercase tracking-[0.5px]" style={{ color: PURPLE }}>Meal plan</span>
        <div className="-mt-1 flex flex-wrap gap-1.5">
          {plan.goals.map((g) => <Chip key={g} tone="purple">{label(MEAL_GOALS, g)}</Chip>)}
          <Chip tone="purple">{label(MEAL_DIETS, plan.primaryDiet)}</Chip>
        </div>
        <p className="text-[15px] leading-[1.45]" style={{ color: "#292524" }}>{plan.summary}</p>
        <div className={`grid gap-2 ${plan.usesNetCarbs ? "grid-cols-3" : "grid-cols-2"}`}>
          <NewStatBox value={fmtNum(plan.avgKcal)} label="cal a day" />
          <NewStatBox value={`${plan.avgProtein} g`} label="protein a day" />
          {plan.usesNetCarbs && plan.avgNetCarbs != null && <NewStatBox value={`${plan.avgNetCarbs} g`} label="net carbs a day" />}
        </div>
        <p className="-mt-1 text-center text-[12px]" style={{ color: MUTED }}>Daily average across the plan</p>
      </section>

      <section className="flex flex-col gap-2.5 px-4 pt-5" style={{ paddingBottom: "170px" }}>
        <span className="mx-1 text-[12px] font-extrabold uppercase tracking-[0.5px]" style={{ color: MUTED }}>Week 1 · Monday</span>
        <div className="overflow-hidden rounded-[18px] bg-white">
          {plan.meals.map((m, i) => (
            <div key={`${m.kind}-${i}`} className="flex w-full items-center gap-3 px-3.5 py-3" style={{ borderTop: i ? "1px solid #F0EDE9" : undefined }}>
              <Tile name={m.label} />
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold leading-snug">{m.label}</span>
                <span className="block text-[13px]" style={{ color: MUTED }}>{m.time ? `${cap(m.kind)} · ${m.time}` : cap(m.kind)}</span>
              </span>
            </div>
          ))}
          {plan.snacks.length > 0 && (
            <div className="flex w-full items-center gap-3 px-3.5 py-3" style={{ borderTop: "1px solid #F0EDE9" }}>
              <Tile name={plan.snacks[0]!} />
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-bold">{`${plan.snacks.length} snacks`}</span>
                <span className="block truncate text-[13px]" style={{ color: MUTED }}>{plan.snacks.join(", ")}</span>
              </span>
            </div>
          )}
        </div>
      </section>

      <div
        className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-2 px-4 pt-[14px]"
        style={{ background: `linear-gradient(180deg, rgba(245,242,236,0) 0%, ${PAGE} 30%)`, paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}
      >
        <button type="button" onClick={() => keepAnd("/signup")} className="h-14 w-full rounded-[28px] text-[16px] font-bold text-white" style={{ background: W.violet, boxShadow: "0 8px 20px rgba(109,40,217,.3)" }}>
          Join free to start this plan
        </button>
        <span className="text-center text-[12px]" style={{ color: W.muted }}>After you sign up, the plan is waiting for you.</span>
      </div>
    </div>
  );
}
