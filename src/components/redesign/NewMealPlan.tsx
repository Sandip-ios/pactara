import { useEffect, useMemo, useState } from "react";
import { mealBackTarget, type MealBackTarget } from "@/lib/meal-plan-back";
import { notFound, useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, MoreHorizontal, Play, Share, ShoppingBag, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAppVersion } from "@/hooks/use-app-version";
import { showTopMessage } from "@/components/workout/savedToast";
import { shareLink } from "@/lib/share-link";
import { SHARE_ORIGIN } from "@/lib/workout-share";
import { mealPlanShareTitle, mealPlanShareUrl } from "@/lib/meal-plans/public-meal-plan";
import { NewStatBox } from "@/components/redesign/NewStatBox";
import { useOpenAtTop } from "@/lib/use-open-at-top";
import { MEAL_DIETS, MEAL_GOALS } from "@/lib/meal-quiz";
import { mealPlanArt } from "@/lib/meal-plan-art";
import { NewConfirm } from "./NewConfirm";
import { BottomBar, Chip, Circle, Label, MacroGrid, RecipeView, Shell, Tag, Tile } from "./RecipeView";
export { Chip, Tile } from "./RecipeView";
import { NewSheet, NewSheetChevron, NewSheetRow } from "./NewSheet";
import { EndMealPlanConfirm, EndMealPlanRow } from "./EndMealPlanConfirm";
import { getMealPlanEaten, getMealPlanPage, setMealEaten, startMyMealPlan } from "@/lib/meal-plans/meal-plan-page.functions";
import type { MealPlanPage } from "@/lib/meal-plans/meal-plan-page.server";
import { recipePhotoUrl } from "@/lib/meal-plans/recipe-photos";
import type { MealPlanContent, MealPlanEntry, MealRecipe, MealSlot } from "@/lib/meal-plans/types";
import { mealDaySubtext, mealEatingEnabled, mealStartLocalDate, mealPlanSubtitle } from "@/lib/meal-plans/week-view";
import {
  allergyBanner, buildGroceryList, ingredientSwap, cap, dailyAverages, dayEntries, dayTotals, dislikeBanner, fmtNum,
  fruitLine, hasSwap, localToday, mealEmoji, mealLine, mondayOf, planDate, planToday, recipeSwaps, usesNetCarbs, type GroceryItem,
  mealStartAction, mealsADay, planWeekdays,
} from "@/lib/meal-plans/plan-view";

export type MealPlanSearch = { view?: "overview" | "day" | "recipe" | "groceries"; week?: number; day?: number; recipe?: string; slot?: MealSlot };

const INK = "#1C1917";
const G700 = "#44403C";
const MUTED = "#78716C";
const PURPLE = "#7C3AED";
const PURPLE_TEXT = "#6D28D9";
const PAGE = "#F5F2EC";
const FONT = "Inter, system-ui, sans-serif";
const TOP = "calc(max(env(safe-area-inset-top), 44px) + 12px)";
const DAYS = [["M", "Mon", "Monday"], ["T", "Tue", "Tuesday"], ["W", "Wed", "Wednesday"], ["T", "Thu", "Thursday"], ["F", "Fri", "Friday"], ["S", "Sat", "Saturday"], ["S", "Sun", "Sunday"]] as const;
const SECTIONS: { title: string; slots: MealSlot[] }[] = [
  { title: "Breakfast", slots: ["breakfast"] }, { title: "Lunch", slots: ["lunch"] }, { title: "Dinner", slots: ["dinner"] }, { title: "Snacks", slots: ["snack1", "snack2"] },
];

type Ctx = MealPlanPage & { slug: string; today: string; anchor: string; go: (s: MealPlanSearch) => void; back: (week: number, day: number) => void; exit: () => void; focusWeek?: number };

export function NewMealPlan({ slug, search }: { slug: string; search: MealPlanSearch }) {
  const fn = useServerFn(getMealPlanPage);
  const q = useQuery({ queryKey: ["meal-plan-page", slug], queryFn: () => fn({ data: { slug } }), staleTime: 60_000 });
  const navigate = useNavigate({ from: "/meal-plans/$slug" });
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const today = useMemo(() => localToday(), []);
  if (q.isSuccess && !q.data) throw notFound();
  if (q.isError) return <Shell><p className="px-6 text-center text-[15px]" style={{ paddingTop: "40vh", color: MUTED }}>Couldn't load this plan. Pull down to try again.</p></Shell>;
  if (!q.data) return <Shell><div aria-busy className="h-[280px]" style={{ background: "linear-gradient(160deg, #DCFCE7 0%, #FEF3C7 100%)" }} /></Shell>;
  const goBack = (t: MealBackTarget) => {
    if (t.kind === "history") router.history.back();
    else if (t.kind === "home") void navigate({ to: "/home", replace: true });
    else void navigate({ search: t.search, replace: true });
  };
  const ctx: Ctx = {
    ...q.data, slug, today,
    // Not started yet: browse as if the plan began this Monday.
    anchor: q.data.startedOn ?? mondayOf(today),
    go: (s) => void navigate({ search: s }),
    // Back returns to the previous screen; only a cold start goes up a level (mealBackTarget).
    back: (w, d) => goBack(mealBackTarget(search.view, w, d, canGoBack)),
    focusWeek: (search.view ?? "overview") === "overview" ? search.week : undefined,
    exit: () => goBack(mealBackTarget("overview", 1, 1, canGoBack)),
  };
  const view = search.view ?? "overview";
  const now = planToday(ctx.anchor, today, q.data.plan.weeks);
  const week = search.week ?? now.week;
  const day = search.day ?? now.day;
  if (view === "day") return <DayScreen ctx={ctx} week={week} day={day} />;
  if (view === "groceries") return <GroceriesScreen ctx={ctx} week={week} />;
  if (view === "recipe") {
    const recipe = q.data.plan.recipes.find((r) => r.slug === search.recipe);
    if (!recipe) throw notFound();
    return <RecipeScreen ctx={ctx} recipe={recipe} week={week} day={day} slot={search.slot} />;
  }
  return <Overview ctx={ctx} />;
}

/* ------------------------------- data hooks ------------------------------- */

function useEaten(ctx: Ctx, date: string) {
  const fn = useServerFn(getMealPlanEaten);
  const save = useServerFn(setMealEaten);
  const qc = useQueryClient();
  const key = ["meal-plan-eaten", ctx.slug, date];
  const q = useQuery({ queryKey: key, queryFn: () => fn({ data: { slug: ctx.slug, from: date, to: date } }), staleTime: 30_000, enabled: mealEatingEnabled(ctx.startedOn) });
  const m = useMutation({
    mutationFn: (v: { slot: MealSlot; eaten: boolean }) => save({ data: { slug: ctx.slug, eatenOn: date, slot: v.slot, eaten: v.eaten } }),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<{ eaten_on: string; slot: MealSlot }[]>(key) ?? [];
      qc.setQueryData(key, v.eaten ? [...prev.filter((r) => r.slot !== v.slot), { eaten_on: date, slot: v.slot }] : prev.filter((r) => r.slot !== v.slot));
      return { prev };
    },
    onError: (_e, _v, c) => qc.setQueryData(key, c?.prev),
    onSettled: () => { void qc.invalidateQueries({ queryKey: ["meal-plan-eaten", ctx.slug] }); void qc.invalidateQueries({ queryKey: ["today-meal"] }); },
  });
  const eaten = new Set((q.data ?? []).map((r) => r.slot));
  return { eaten, toggle: (slot: MealSlot) => m.mutate({ slot, eaten: !eaten.has(slot) }) };
}

/* -------------------------------- building -------------------------------- */

/** The recipe's photo when we have one, else the emoji tile the screen always had. */
export function MealThumb({ slug, name, size = 44, radius = 12 }: { slug?: string | null; name: string; size?: number; radius?: number }) {
  const url = recipePhotoUrl(slug);
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <Tile name={name} size={size} />;
  return <img src={url} alt="" loading="lazy" decoding="async" width={size} height={size} onError={() => setFailed(true)} className="shrink-0 object-cover" style={{ width: size, height: size, borderRadius: radius, background: "#1C1917" }} />;
}

function EatenCheck({ name, eaten, onToggle }: { name: string; eaten: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-label={eaten ? `Mark ${name} as not eaten` : `Mark ${name} as eaten`} aria-pressed={eaten} onClick={onToggle}
      className="mr-3.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
      style={eaten ? { background: PURPLE, color: "#FFF" } : { border: "1.5px solid #D6D3D1", color: "transparent" }}>
      <Check size={14} strokeWidth={3} />
    </button>
  );
}

type Row = { entry: MealPlanEntry; recipe?: MealRecipe; swapped: boolean };

function rowsFor(ctx: Ctx, week: number, day: number): Row[] {
  const byslug = new Map(ctx.plan.recipes.map((r) => [r.slug, r]));
  return dayEntries(ctx.plan, week, day).map((entry) => {
    const recipe = entry.recipe_slug ? byslug.get(entry.recipe_slug) : undefined;
    return { entry, recipe, swapped: !!recipe && hasSwap(recipeSwaps(recipe, ctx.plan.swaps, ctx.allergies, ctx.dislikes)) };
  });
}

function MealRow({ row, first, onOpen, eaten, onToggle, nutrition }: { row: Row; first: boolean; onOpen?: () => void; eaten?: boolean; onToggle?: () => void; nutrition: boolean }) {
  const { entry, recipe } = row;
  const body = (
    <>
      <MealThumb slug={entry.recipe_slug} name={entry.label} size={52} />
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold leading-snug">{entry.label}</span>
        {(recipe || nutrition) && <span className="block text-[13px]" style={{ color: MUTED }}>{recipe ? mealLine(recipe, nutrition) : fruitLine(nutrition)}</span>}
        {(entry.leftovers || row.swapped) && (
          <span className="mt-1 flex flex-wrap gap-1">
            {entry.leftovers && <Tag>Leftovers</Tag>}
            {row.swapped && <Tag swapped>Swapped for you</Tag>}
          </span>
        )}
      </span>
      {onOpen && <ChevronRight size={20} className="shrink-0" style={{ color: "#A8A29E" }} aria-hidden />}
    </>
  );
  const border = { borderTop: first ? undefined : "1px solid #F0EDE9" };
  if (!onToggle) {
    const cls = "flex w-full items-center gap-3 px-3.5 py-3 text-left";
    return onOpen ? <button type="button" onClick={onOpen} className={cls} style={border}>{body}</button> : <div className={cls} style={border}>{body}</div>;
  }
  const cls = "flex min-w-0 flex-1 items-center gap-3 py-3 pl-3.5 pr-3 text-left";
  return (
    <div className="flex items-center" style={border}>
      {onOpen ? <button type="button" onClick={onOpen} className={cls}>{body}</button> : <div className={cls}>{body}</div>}
      <EatenCheck name={entry.label} eaten={!!eaten} onToggle={onToggle} />
    </div>
  );
}

/* -------------------------------- overview -------------------------------- */

const label = (list: { value: string; label: string }[], v: string) => list.find((x) => x.value === v)?.label ?? cap(v);

function Overview({ ctx }: { ctx: Ctx }) {
  const { plan } = ctx;
  const art = mealPlanArt(plan);
  const avg = useMemo(() => dailyAverages(plan), [plan]);
  const net = usesNetCarbs(plan);
  const freeFrom = plan.free_from.filter((f) => f !== "Halal" && f !== "Kosher");
  const halal = plan.free_from.includes("Halal") || plan.free_from.includes("Kosher");
  const startFn = useServerFn(startMyMealPlan);
  const qc = useQueryClient();
  const version = useAppVersion();
  const [sharing, setSharing] = useState(false);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const myWeek = ctx.startedOn ? planToday(ctx.startedOn, ctx.today, plan.weeks).week : 0;
  const other = ctx.otherActive;
  const otherWeek = other ? planToday(other.startedOn, ctx.today, other.weeks).week : 0;
  const onStartTap = () => {
    if (mealStartAction(other, ctx.slug) === "confirm") setConfirmSwitch(true);
    else start.mutate();
  };
  const share = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const { data } = await supabase.auth.getSession();
      const me = data.session?.user.id;
      if (!me) return;
      const title = mealPlanShareTitle(plan.name);
      const outcome = await shareLink({ title, text: title, url: mealPlanShareUrl(SHARE_ORIGIN, ctx.slug, me) });
      if (outcome === "copied") showTopMessage("Link copied", version, { success: true });
      else if (outcome === "failed") showTopMessage("Couldn't share. Try again.", version);
    } finally {
      setSharing(false);
    }
  };
  const start = useMutation({
    mutationFn: () => startFn({ data: { slug: ctx.slug, startedOn: mondayOf(ctx.today) } }),
    onSuccess: (res) => {
      qc.setQueryData<MealPlanPage | null>(["meal-plan-page", ctx.slug], (p) => (p ? { ...p, startedOn: res.startedOn, startedAt: res.startedAt, otherActive: null } : p));
      setConfirmSwitch(false);
      ctx.go({ view: "day" });
    },
  });
  return (
    <Shell>
      <div className="relative flex h-[280px] items-end overflow-hidden px-5 pb-5" data-meal-tone={art.tone}>
        <span className="absolute right-6 top-[96px] text-[88px] leading-none" aria-hidden>{art.emoji}</span>
        <div className="absolute left-4 right-4 flex justify-between" style={{ top: TOP }}>
          <Circle label="Back" onClick={ctx.exit}><ChevronLeft size={24} /></Circle>
          {ctx.startedOn
            ? <Circle label="Meal plan options" onClick={() => setMenuOpen(true)}><MoreHorizontal size={22} /></Circle>
            : <Circle label="Share" onClick={() => void share()}><Share size={20} /></Circle>}
        </div>
        <div className="relative">
          <h1 className="text-[30px] font-extrabold leading-tight tracking-[-0.5px]">{plan.name}</h1>
          <div className="text-[15px] font-semibold" style={{ color: G700 }}>{mealPlanSubtitle(plan.weeks, mealsADay(plan))}</div>
        </div>
      </div>

      <section className="flex flex-col gap-3 bg-white px-5 pb-5 pt-5">
        <span className="text-[12px] font-extrabold uppercase tracking-[0.5px]" style={{ color: PURPLE }}>Meal plan</span>
        <div className="-mt-1 flex flex-wrap gap-1.5">
          {plan.goals.map((g) => <Chip key={g} tone="purple">{label(MEAL_GOALS, g)}</Chip>)}
          <Chip tone="purple">{label(MEAL_DIETS, plan.primary_diet)}</Chip>
        </div>
        <p className="text-[15px] leading-[1.45]" style={{ color: "#292524" }}>{plan.summary}</p>
        {ctx.canSeeNutrition && <><div className={`grid gap-2 ${net ? "grid-cols-3" : "grid-cols-2"}`}>
          <NewStatBox value={fmtNum(avg.kcal)} label="cal a day" />
          <NewStatBox value={`${avg.protein} g`} label="protein a day" />
          {net && <NewStatBox value={`${avg.carbs} g`} label="net carbs a day" />}
        </div>
        <p className="-mt-1 text-center text-[12px]" style={{ color: MUTED }}>Daily average across the plan</p></>}
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-bold" style={{ color: G700 }}>Free from</span>
          <div className="flex flex-wrap gap-1.5">{freeFrom.map((f) => <Chip key={f}>{f}</Chip>)}</div>
          {halal && <p className="mt-0.5 text-[13px] leading-snug" style={{ color: MUTED }}>{plan.details.halal_kosher}</p>}
        </div>
      </section>

      <section className="flex flex-col gap-2.5 px-4 pt-5" style={{ paddingBottom: "130px" }}>
        <MealWeeks ctx={ctx} />
        <div className="mt-2 overflow-hidden rounded-[18px] bg-white">
          <Collapsible title="Prep" text={plan.details.prep} first />
          <Collapsible title="Label checks" text={plan.details.label_checks} />
        </div>
      </section>

      <BottomBar>
        {ctx.startedOn ? (
          <button type="button" onClick={() => ctx.go({ view: "day" })} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-[17px] font-bold text-white" style={{ background: PURPLE }}>Open today</button>
        ) : (
          <button type="button" disabled={start.isPending} onClick={onStartTap} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-[17px] font-bold text-white disabled:opacity-70" style={{ background: PURPLE }}>
            <Play size={18} fill="currentColor" aria-hidden /> Start plan
          </button>
        )}
        {start.isError && <p role="alert" className="mt-2 text-center text-[13px]" style={{ color: "#B91C1C" }}>Couldn't start the plan. Try again.</p>}
      </BottomBar>
      <NewConfirm
        open={confirmSwitch}
        onOpenChange={setConfirmSwitch}
        tone="primary"
        title={`Switch to ${plan.name}?`}
        subtitle={other ? `You're on ${other.name} (week ${otherWeek} of ${other.weeks}). Starting ${plan.name} replaces it and starts this week.` : ""}
        action="Switch plan"
        busy={start.isPending}
        error={start.isError ? "Couldn't start the plan. Try again." : null}
        onConfirm={() => start.mutate()}
      />
      <NewSheet open={menuOpen} onOpenChange={setMenuOpen} title={plan.name} hideTitle>
        <div data-plan-menu>
          <NewSheetRow simple className={MENU_ROW} leading={<Share />} title="Share plan" trailing={<NewSheetChevron />} onClick={() => { setMenuOpen(false); void share(); }} />
          <EndMealPlanRow className={MENU_ROW} onClick={() => { setMenuOpen(false); setEndOpen(true); }} />
        </div>
      </NewSheet>
      <EndMealPlanConfirm open={endOpen} onOpenChange={setEndOpen} slug={ctx.slug} name={plan.name} week={myWeek} weeks={plan.weeks} />
    </Shell>
  );
}

function MealWeeks({ ctx }: { ctx: Ctx }) {
  const started = mealEatingEnabled(ctx.startedOn);
  const actualStartDay = started ? mealStartLocalDate(ctx.startedAt) : null;
  const current = planToday(ctx.anchor, ctx.today, ctx.plan.weeks);
  const week = started ? current.week : 1;
  const focus = ctx.focusWeek;
  const [allWeeks, setAllWeeks] = useState(focus != null && focus !== week);
  const [openWeek, setOpenWeek] = useState<number | null>(focus ?? week);
  const load = useServerFn(getMealPlanEaten);
  // One date-range read for the visible weeks, never one request per day.
  const order = planWeekdays(ctx.anchor);
  const from = planDate(ctx.anchor, ctx.today, allWeeks ? 1 : week, order[0]!, ctx.plan.weeks);
  const to = planDate(ctx.anchor, ctx.today, allWeeks ? ctx.plan.weeks : week, order[6]!, ctx.plan.weeks);
  const q = useQuery({
    queryKey: ["meal-plan-eaten", ctx.slug, from, to],
    queryFn: () => load({ data: { slug: ctx.slug, from, to } }),
    enabled: started, staleTime: 30_000,
  });
  const dayRows = (w: number) => order.map((d, i) => {
    const name = DAYS[d - 1]![2];
    const dinner = dayEntries(ctx.plan, w, d).find((e) => e.slot === "dinner");
    const date = planDate(ctx.anchor, ctx.today, w, d, ctx.plan.weeks);
    return <button key={name} type="button" onClick={() => ctx.go({ view: "day", week: w, day: d })}
      className="flex w-full items-center gap-3 px-3.5 py-3 text-left" style={{ borderTop: i ? "1px solid #F0EDE9" : undefined }}>
      <Tile name={dinner?.label ?? ""} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[16px] font-bold leading-snug">{name}
          {started && date === ctx.today && <span className="rounded-full px-[7px] py-[2px] text-[10px] font-extrabold" style={{ color: PURPLE_TEXT, background: "#EDE9FE" }}>TODAY</span>}
        </span>
        <span className="block text-[13px]" style={{ color: MUTED }}>{mealDaySubtext(ctx.plan, w, d, actualStartDay, date, ctx.today, q.data ?? [], ctx.canSeeNutrition)}</span>
      </span>
      <ChevronRight size={20} className="shrink-0" style={{ color: "#A8A29E" }} aria-hidden />
    </button>;
  });
  return <>
    <div className="mx-1 flex items-center justify-between">
      <span className="text-[12px] font-extrabold uppercase tracking-[0.5px]" style={{ color: MUTED }}>{started ? (allWeeks ? "ALL WEEKS" : "THIS WEEK") : "WEEK 1"}</span>
      {started && <span className="text-[12px] font-extrabold" style={{ color: PURPLE }}>{`Week ${week} of ${ctx.plan.weeks}`}</span>}
    </div>
    <div className="overflow-hidden rounded-[18px] bg-white" data-meal-week-list>
      {allWeeks ? Array.from({ length: ctx.plan.weeks }, (_, i) => i + 1).map((w) => <div key={w} style={{ borderTop: w > 1 ? "1px solid #F0EDE9" : undefined }}>
        <button type="button" aria-expanded={openWeek === w} onClick={() => setOpenWeek(openWeek === w ? null : w)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left">
          <span className="flex-1 text-[16px] font-bold">Week {w}{w === week && <span style={{ color: PURPLE }}> · This week</span>}</span>
          {openWeek === w ? <ChevronUp size={20} style={{ color: MUTED }} /> : <ChevronDown size={20} style={{ color: MUTED }} />}
        </button>
        {openWeek === w && dayRows(w)}
      </div>) : dayRows(week)}
      {started && !allWeeks && week < ctx.plan.weeks && <button type="button" onClick={() => { setAllWeeks(true); setOpenWeek(week); }}
        className="block w-full px-3.5 py-3.5 text-left text-[14px] font-bold" style={{ color: PURPLE, borderTop: "1px solid #F0EDE9" }}>Show weeks {week + 1} to {ctx.plan.weeks}</button>}
      {started && !allWeeks && week === ctx.plan.weeks && week > 1 && <button type="button" onClick={() => { setAllWeeks(true); setOpenWeek(week); }}
        className="block w-full px-3.5 py-3.5 text-left text-[14px] font-bold" style={{ color: PURPLE, borderTop: "1px solid #F0EDE9" }}>All weeks</button>}
    </div>
  </>;
}

function Collapsible({ title, text, first }: { title: string; text: string; first?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ borderTop: first ? undefined : "1px solid #F0EDE9" }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex min-h-[52px] w-full items-center gap-3 px-3.5 py-3 text-left">
        <span className="min-w-0 flex-1 text-[16px] font-bold">{title}</span>
        {open ? <ChevronUp size={20} style={{ color: MUTED }} aria-hidden /> : <ChevronDown size={20} style={{ color: MUTED }} aria-hidden />}
      </button>
      {open && <p className="px-3.5 pb-3.5 text-[14px] leading-[1.45]" style={{ color: G700 }}>{cap(text)}</p>}
    </div>
  );
}

/* ----------------------------------- day ---------------------------------- */

function DayScreen({ ctx, week, day }: { ctx: Ctx; week: number; day: number }) {
  const rows = rowsFor(ctx, week, day);
  const date = planDate(ctx.anchor, ctx.today, week, day, ctx.plan.weeks);
  const { eaten, toggle } = useEaten(ctx, date);
  const t = dayTotals(ctx.plan, week, day);
  const net = usesNetCarbs(ctx.plan);
  const done = rows.filter((r) => eaten.has(r.entry.slot)).length;
  const eatingEnabled = mealEatingEnabled(ctx.startedOn);
  return (
    <Shell>
      <div className="bg-white px-4 pb-3" style={{ paddingTop: TOP }}>
        <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center">
          <Circle label="Back" onClick={() => ctx.back(week, day)}><ChevronLeft size={24} /></Circle>
          <div className="min-w-0 text-center">
            <div className="truncate text-[17px] font-extrabold">{ctx.plan.name}</div>
            <div className="text-[12px] font-extrabold uppercase tracking-[0.5px]" style={{ color: PURPLE }}>{`Week ${week} of ${ctx.plan.weeks}`}</div>
          </div>
          <Circle label="Groceries" onClick={() => ctx.go({ view: "groceries", week })}><ShoppingBag size={20} /></Circle>
        </div>
      </div>
      <div className="flex flex-col gap-3 px-4 pt-3" style={{ paddingBottom: "max(32px, env(safe-area-inset-bottom))" }}>
        <div className="grid grid-cols-7 rounded-[18px] bg-white px-1.5 py-3" data-week-strip>
          {planWeekdays(ctx.anchor).map((d) => { const [letter, short, name] = DAYS[d - 1]!; return (
            <button key={short} type="button" aria-label={name} onClick={() => ctx.go({ view: "day", week, day: d })} className="flex flex-col items-center gap-1.5">
              <span className="text-[12px]" style={{ color: MUTED }}>{short}</span>
              <span className="flex h-10 w-10 items-center justify-center rounded-full text-[15px] font-bold" style={d === day ? { background: PURPLE, color: "#FFF" } : { background: "#F0EDE8", color: INK }} aria-current={d === day ? "date" : undefined}>{letter}</span>
            </button>
          ); })}
        </div>

        {(ctx.canSeeNutrition || eatingEnabled) && <div className="flex flex-col gap-2.5 rounded-[18px] bg-white p-3.5">
          {ctx.canSeeNutrition && <><span className="text-[12px] font-extrabold uppercase tracking-[0.5px]" style={{ color: MUTED }}>{`${DAYS[day - 1]![2]} totals`}</span>
          <MacroGrid items={[{ value: fmtNum(t.kcal), label: "cal" }, { value: `${t.protein} g`, label: "protein" }, { value: `${t.carbs} g`, label: net ? "net carbs" : "carbs" }, { value: `${t.fat} g`, label: "fat" }]} /></>}
          {eatingEnabled && <span className="text-[13px]" style={{ color: MUTED }}>{`${done} of ${rows.length} eaten`}</span>}
        </div>}

        {SECTIONS.map((s) => {
          const list = rows.filter((r) => s.slots.includes(r.entry.sitting ?? r.entry.slot));
          if (!list.length) return null;
          return (
            <div key={s.title} className="flex flex-col gap-2.5">
              <Label>{s.title}</Label>
              <div className="overflow-hidden rounded-[18px] bg-white">
                {list.map((r, i) => (
                  <MealRow key={r.entry.slot} row={r} first={i === 0} nutrition={ctx.canSeeNutrition} eaten={eaten.has(r.entry.slot)} onToggle={eatingEnabled ? () => toggle(r.entry.slot) : undefined}
                    onOpen={r.recipe ? () => ctx.go({ view: "recipe", recipe: r.recipe?.slug, week, day, slot: r.entry.slot }) : undefined} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Shell>
  );
}

/* --------------------------------- recipe --------------------------------- */

function RecipeScreen({ ctx, recipe: r, week, day, slot }: { ctx: Ctx; recipe: MealRecipe; week: number; day: number; slot?: MealSlot }) {
  const sw = recipeSwaps(r, ctx.plan.swaps, ctx.allergies, ctx.dislikes);
  const swapped = hasSwap(sw);
  const date = planDate(ctx.anchor, ctx.today, week, day, ctx.plan.weeks);
  const { eaten, toggle } = useEaten(ctx, date);
  const isEaten = !!slot && eaten.has(slot);
  const showEatenBar = !!slot && mealEatingEnabled(ctx.startedOn);
  return (
    <RecipeView
      recipe={r}
      canSeeNutrition={ctx.canSeeNutrition}
      onBack={() => ctx.back(week, day)}
      banners={swapped ? [...sw.allergy.map((a) => allergyBanner(a)), ...sw.dislike.map((d) => dislikeBanner(d))] : []}
      swapFor={swapped ? (ing) => ingredientSwap(ing, sw) : undefined}
      hiddenNotes={sw.usedNotes}
      bottom={slot && showEatenBar ? (
        <button type="button" aria-pressed={isEaten} onClick={() => toggle(slot)}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-[17px] font-bold"
          style={isEaten ? { background: "#F3EEFF", color: PURPLE_TEXT, border: `1.5px solid ${PURPLE}` } : { background: PURPLE, color: "#FFF" }}>
          {isEaten ? <><Check size={18} strokeWidth={3} aria-hidden /> Eaten</> : "Mark as eaten"}
        </button>
      ) : undefined}
    />
  );
}

/* -------------------------------- groceries ------------------------------- */

function useTicks(slug: string, week: number) {
  const key = `meal-plan-groceries:${slug}:${week}`;
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  useEffect(() => {
    try { setTicked(new Set(JSON.parse(localStorage.getItem(key) ?? "[]") as string[])); } catch { setTicked(new Set()); }
  }, [key]);
  const toggle = (k: string) => setTicked((cur) => {
    const next = new Set(cur);
    if (next.has(k)) next.delete(k); else next.add(k);
    try { localStorage.setItem(key, JSON.stringify([...next])); } catch { /* private mode: ticks stay for this visit */ }
    return next;
  });
  return { ticked, toggle };
}

function GroceryRow({ item, checked, onToggle, first }: { item: GroceryItem; checked: boolean; onToggle: () => void; first: boolean }) {
  return (
    <button type="button" aria-label={item.name} aria-pressed={checked} onClick={onToggle} className="flex min-h-[50px] w-full items-center gap-3 px-3.5 py-3 text-left" style={{ borderTop: first ? undefined : "1px solid #F0EDE9" }}>
      <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full" style={checked ? { background: PURPLE, color: "#FFF" } : { border: "1.5px solid #D6D3D1", color: "transparent" }} aria-hidden>
        <Check size={14} strokeWidth={3} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug" style={{ color: checked ? "#A8A29E" : INK }}>{item.name}</span>
        {item.swapNote && <span className="mt-0.5 block text-[12px] leading-snug" style={{ color: PURPLE_TEXT }}>{item.swapNote}</span>}
      </span>
      {item.amount && <span className="max-w-[42%] shrink-0 text-right text-[13px] font-bold leading-snug" style={{ color: checked ? "#A8A29E" : G700 }}>{item.amount}</span>}
    </button>
  );
}

function GroceriesScreen({ ctx, week }: { ctx: Ctx; week: number }) {
  const { swaps: swapInfo, sections } = useMemo(() => buildGroceryList(ctx.plan as MealPlanContent, week, ctx.allergies, ctx.dislikes), [ctx.plan, week, ctx.allergies, ctx.dislikes]);
  const { ticked, toggle } = useTicks(ctx.slug, week);
  const [staplesOpen, setStaplesOpen] = useState(false);
  const entries = ctx.plan.entries.filter((e) => e.week === week);
  const grouped = mealsADay(ctx.plan);
  const meals = grouped ? grouped * ctx.plan.days_per_week : entries.filter((e) => !e.slot.startsWith("snack")).length;
  const snacks = entries.length - meals;
  const staples = sections.find((s) => s.section === "You probably have these");
  return (
    <Shell>
      <div className="bg-white px-4 pb-3" style={{ paddingTop: TOP }}>
        <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center">
          <Circle label="Back" onClick={() => ctx.back(week, planWeekdays(ctx.anchor)[0]!)}><ChevronLeft size={24} /></Circle>
          <div className="min-w-0 text-center">
            <div className="truncate text-[17px] font-extrabold">{`Week ${week} groceries`}</div>
            <div className="text-[12px] font-extrabold uppercase tracking-[0.5px]" style={{ color: PURPLE }}>{ctx.plan.name}</div>
          </div>
          <span />
        </div>
      </div>

      <div className="flex flex-col gap-3 px-4 pt-3" style={{ paddingBottom: "max(32px, env(safe-area-inset-bottom))" }}>
        <p className="px-1 text-[14px] leading-[1.45]" style={{ color: MUTED }}>{`Everything for this week's ${meals} meals${grouped ? "" : ` and ${snacks} snacks`}. Tap to tick off.`}</p>
        {swapInfo.length > 0 && (
          <section className="overflow-hidden rounded-[18px] pb-1" style={{ background: "#F3EEFF" }}>
            <h2 className="flex items-center gap-1.5 px-3.5 pb-2 pt-4 text-[17px] font-extrabold" style={{ color: PURPLE_TEXT }}>
              <Sparkles size={16} aria-hidden />Swaps for you
            </h2>
            {swapInfo.map((sw, i) => (
              <div key={sw.key} className="flex items-start gap-3 px-3.5 py-3" style={{ borderTop: i ? "1px solid #E9DFFF" : undefined }}>
                <Sparkles size={16} className="mt-[2px] shrink-0" style={{ color: PURPLE }} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-snug" style={{ color: "#3B0764" }}>{sw.text}</span>
                  <span className="mt-0.5 block text-[12px] leading-snug" style={{ color: PURPLE_TEXT }}>{sw.recipes.join(", ")}</span>
                </span>
              </div>
            ))}
          </section>
        )}
        {sections.filter((s) => s !== staples).map((s) => (
          <section key={s.section} className="overflow-hidden rounded-[18px] bg-white">
            <h2 className="px-3.5 pb-2 pt-4 text-[17px] font-extrabold">{s.section}</h2>
            {s.items.map((item, i) => <GroceryRow key={item.key} item={item} checked={ticked.has(item.key)} onToggle={() => toggle(item.key)} first={i === 0} />)}
          </section>
        ))}
        {staples && (
          <section className="overflow-hidden rounded-[18px] bg-white">
            <button type="button" aria-expanded={staplesOpen} onClick={() => setStaplesOpen((o) => !o)} className="flex min-h-[56px] w-full items-center gap-3 px-3.5 py-4 text-left">
              <h2 className="min-w-0 flex-1 text-[17px] font-extrabold">You probably have these</h2>
              <span className="shrink-0 text-[13px] font-semibold" style={{ color: MUTED }}>{`${staples.items.length} items`}</span>
              {staplesOpen ? <ChevronUp size={20} style={{ color: MUTED }} aria-hidden /> : <ChevronDown size={20} style={{ color: MUTED }} aria-hidden />}
            </button>
            {staplesOpen && staples.items.map((item, i) => <GroceryRow key={item.key} item={item} checked={ticked.has(item.key)} onToggle={() => toggle(item.key)} first={i === 0} />)}
          </section>
        )}
      </div>
    </Shell>
  );
}


/** Same menu row styling as the workout plan options sheet. */
const MENU_ROW = "!h-14 border-b-0 py-0";
