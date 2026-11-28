import { useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useOpenAtTop } from "@/lib/use-open-at-top";
import { useStatusBarScrollToTop } from "@/lib/status-bar-scroll";
import { useToastAbove } from "@/lib/toast-offset";
import { Button } from "@/components/ui/button";
import { parseQuizGoal } from "@/lib/plan-quiz";
import { newToast } from "@/components/redesign/new-toast";
import { useMealPlans, usePlanAnswers, useSavePlanAnswers } from "@/hooks/use-meal-plans";
import {
  ALLERGIES,
  MEAL_GOALS,
  NONE,
  RESTRICTIONS,
  carriedMealGoal,
  cleanDislikes,
  joinAvoid,
  matchMealPlans,
  mealDietOptions,
  mealDroppedNote,
  mealGoalOptions,
  mealMetaLine,
  mealProgress,
  mealRhythmOptions,
  parseDiet,
  parseMealGoal,
  parseRhythm,
  splitAvoid,
  toggleMealRestriction,
  visibleFoods,
  type MealAnswers,
  type MealOption,
  type MealPlan,
  type PlanAnswersRow,
} from "@/lib/meal-quiz";

const BG = "#F5F2EC";
const INK = "#1C1917";
const GRAY = "#57534E";
const PURPLE = "#7C3AED";
const FONT = "Inter, system-ui, sans-serif";
const ABOVE_HOME = "max(16px, calc(env(safe-area-inset-bottom) + 12px))";
const CARD_RING = "inset 0 0 0 1px #EDEAE6";
const ON_RING = `inset 0 0 0 2px ${PURPLE}`;
const QUIZ_STEPS = 5;

export type MealQuizSearch = {
  step?: number;
  goal?: string;
  diet?: string;
  avoid?: string;
  dislikes?: string;
  meals?: string;
  from?: string;
  trainingGoal?: string;
  edit?: number;
};

const list = (v?: string) => (v ? v.split(",").filter(Boolean) : []);

/** New-version meal plan quiz (behind meal_plans_enabled). Same look as NewFindPlan. */
export function NewFindMealPlan({ search: input }: { search: MealQuizSearch }) {
  const scrollRef = useOpenAtTop();
  useStatusBarScrollToTop();
  const navigate = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const saved = usePlanAnswers();
  const save = useSavePlanAnswers();
  const teen = saved.data?.teen ?? false;
  const row = saved.data?.answers;
  const edit = input.edit === 1;

  // URL answers win; otherwise prefill from the saved record.
  const savedAvoid = row ? joinAvoid(row) : null;
  const search: MealQuizSearch = {
    goal: row?.meal_goal ?? undefined,
    diet: row?.diet ?? undefined,
    avoid: savedAvoid ? savedAvoid.join(",") : undefined,
    dislikes: row?.dislikes ? (row.dislikes.length ? row.dislikes.join(",") : "none") : undefined,
    meals: row?.meal_rhythm ?? undefined,
    ...input,
  };
  const trainingGoal = parseQuizGoal(search.trainingGoal);
  const carriedGoal = search.from === "workout" ? carriedMealGoal(trainingGoal, teen) : undefined;
  const goal = carriedGoal ?? parseMealGoal(search.goal, teen);
  const diet = parseDiet(search.diet, teen);
  const avoid = search.avoid === undefined ? undefined : list(search.avoid);
  const dislikes = search.dislikes === undefined ? undefined : search.dislikes === "none" ? [] : list(search.dislikes);
  const rhythm = parseRhythm(search.meals, teen);
  const firstMissing = !goal ? 1 : !diet ? 2 : !avoid?.length ? 3 : dislikes === undefined ? 4 : !rhythm ? 5 : 6;
  const wanted = search.step ?? (carriedGoal ? 2 : 1);
  const step = edit ? Math.min(Math.max(wanted, 1), QUIZ_STEPS) : Math.min(wanted, firstMissing);
  const carried = Boolean(carriedGoal) && step > 1;
  const progress = mealProgress(step, carried);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [step, scrollRef]);

  const persist = (patch: Partial<PlanAnswersRow>) =>
    save.mutateAsync(patch).catch(() => {
      newToast("Couldn't save your answers. Check your connection and try again.");
      throw new Error("save failed");
    });

  const go = (next: MealQuizSearch, patch?: Partial<PlanAnswersRow>) => {
    if (patch) void persist(carriedGoal && !patch.meal_goal ? { meal_goal: carriedGoal, ...patch } : patch).catch(() => undefined);
    return navigate({ to: "/find-meal-plan", search: { ...input, ...next }, replace: true, resetScroll: false });
  };
  const toPrefs = () => navigate({ to: "/profile/preferences" });
  const saveEdit = async (patch: Partial<PlanAnswersRow>) => {
    try {
      await persist(patch);
      void toPrefs();
    } catch {
      /* toast shown */
    }
  };
  const close = () => {
    if (edit) return void toPrefs();
    if (canGoBack) router.history.back();
    else void navigate({ to: "/home" });
  };
  const back = () => (edit || step <= 1 || (carried && step === 2) ? close() : go({ step: step - 1 }));
  const restart = () => void navigate({ to: "/find-meal-plan", search: carriedGoal ? { from: "workout", trainingGoal: search.trainingGoal, step: 2 } : { step: 1 }, replace: true });

  if (saved.isLoading) return <div className="fixed inset-0" style={{ background: BG }} />;

  const avoidPatch = (picked: string[]) => splitAvoid(picked);
  const answers: MealAnswers | null =
    goal && diet && avoid?.length && dislikes && rhythm
      ? { goal, diet, ...splitAvoid(avoid), dislikes: cleanDislikes(dislikes, avoid), rhythm }
      : null;

  return (
    <div ref={scrollRef} data-scroll-root className="redesign-step3 fixed inset-0 w-full overflow-y-auto overscroll-none" style={{ background: BG, color: INK, fontFamily: FONT }}>
      <div className="flex min-h-full flex-col px-4 pt-new-top" style={{ paddingBottom: "calc(170px + env(safe-area-inset-bottom))" }}>
        {step <= QUIZ_STEPS ? (
          <>
            <TopBar step={progress.question} total={progress.total} onBack={back} onClose={close} edit={edit} />
            {step === 1 && <GoalStep key={`g-${goal}`} teen={teen} value={goal} edit={edit} onPick={(g) => (edit ? saveEdit({ meal_goal: g }) : go({ goal: g, from: "meal", step: 2 }, { meal_goal: g }))} />}
            {step === 2 && (
              <DietStep
                key={`d-${diet}`}
                teen={teen}
                value={diet}
                edit={edit}
                onPick={(d) => (edit ? saveEdit({ diet: d }) : go({ diet: d, goal, step: 3 }, { diet: d }))}
                goalLine={
                  carried ? (
                    <span>
                      Goal: {MEAL_GOALS.find((g) => g.value === carriedGoal)?.label} ·{" "}
                      <Button variant="link" className="h-auto p-0 text-[13px] text-[var(--new-purple)]" onClick={() => go({ step: 1, from: "meal", goal: carriedGoal })}>
                        Change
                      </Button>
                    </span>
                  ) : undefined
                }
              />
            )}
            {step === 3 && (
              <RestrictionsStep
                initial={avoid}
                edit={edit}
                onContinue={(p) => {
                  const patch = { ...avoidPatch(p), ...(dislikes ? { dislikes: cleanDislikes(dislikes, p) } : {}) };
                  return edit ? saveEdit(patch) : go({ avoid: p.join(","), goal, diet, step: 4 }, patch);
                }}
              />
            )}
            {step === 4 && (
              <DislikesStep
                initial={dislikes}
                avoid={avoid ?? []}
                edit={edit}
                onContinue={(p) => (edit ? saveEdit({ dislikes: p }) : go({ dislikes: p.join(",") || "none", goal, diet, avoid: search.avoid, step: 5 }, { dislikes: p }))}
              />
            )}
            {step === 5 && <RhythmStep key={`r-${rhythm}`} teen={teen} value={rhythm} edit={edit} onPick={(m) => (edit ? saveEdit({ meal_rhythm: m }) : go({ meals: m, goal, diet, avoid: search.avoid, dislikes: search.dislikes, step: 6 }, { meal_rhythm: m }))} />}
          </>
        ) : answers ? (
          <Results answers={answers} onClose={close} onRestart={restart} />
        ) : null}
      </div>
    </div>
  );
}

function TopBar({ step, total, onBack, onClose, edit }: { step: number; total: number; onBack: () => void; onClose: () => void; edit: boolean }) {
  return (
    <div className="-mx-2 mb-5 flex items-center gap-2">
      <button type="button" onClick={onBack} aria-label={edit || step <= 1 ? "Close" : "Back"} className="flex h-11 w-11 shrink-0 items-center justify-center">
        <ChevronLeft size={26} />
      </button>
      {edit ? (
        <span className="flex-1" />
      ) : (
        <div className="flex flex-1 gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step} aria-label={`Question ${step} of ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className="h-1 flex-1 rounded-full" style={{ background: i < step ? PURPLE : "#E7E2DA" }} />
          ))}
        </div>
      )}
      <button type="button" onClick={onClose} aria-label="Close quiz" className="flex h-11 w-11 shrink-0 items-center justify-center">
        <X size={22} />
      </button>
    </div>
  );
}

function Title({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-5 flex flex-col gap-1.5">
      <h1 className="text-[26px] font-extrabold leading-[1.15] tracking-[-0.4px]">{title}</h1>
      <p className="text-[14px] leading-snug" style={{ color: GRAY }}>{sub}</p>
    </div>
  );
}

function Check22({ on }: { on: boolean }) {
  return (
    <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full" style={on ? { background: PURPLE, color: "#FFFFFF" } : { border: "2px solid #D6D3D1" }} aria-hidden>
      {on && <Check size={14} strokeWidth={3} />}
    </span>
  );
}

/** Quiz: tap then move on. Edit mode: tap only selects; Save commits. */
function useTapThenGo(value: string | undefined, onPick: (value: string) => void, edit: boolean) {
  const [picked, setPicked] = useState<string | undefined>(value);
  const timer = useRef<number | null>(null);
  useEffect(() => () => void (timer.current && window.clearTimeout(timer.current)), []);
  return {
    picked,
    tap: (next: string) => {
      setPicked(next);
      if (edit) return;
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => onPick(next), 220);
    },
  };
}

function SaveBar({ disabled, onSave }: { disabled?: boolean; onSave: () => void }) {
  return (
    <BottomBar>
      <Primary disabled={disabled} onClick={onSave}>Save</Primary>
    </BottomBar>
  );
}

function GoalStep({ teen, value, onPick, edit }: { teen: boolean; value?: string; onPick: (value: string) => void; edit: boolean }) {
  const { picked, tap } = useTapThenGo(value, onPick, edit);
  return (
    <>
      <Title title="What's your goal?" sub="Tap one to keep going." />
      <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Goal">
        {mealGoalOptions(teen).map((option) => {
          const on = picked === option.value;
          return (
            <button key={option.value} type="button" role="radio" aria-checked={on} onClick={() => tap(option.value)} className="relative flex min-h-[106px] flex-col items-start gap-2 rounded-[16px] bg-white p-3 text-left" style={{ boxShadow: on ? ON_RING : CARD_RING }}>
              <span className="flex h-10 w-10 items-center justify-center rounded-[10px] text-[21px]" style={{ background: goalTint(option.value) }} aria-hidden>{option.emoji}</span>
              <span className="flex flex-col">
                <span className="text-[16px] font-extrabold leading-tight">{option.label}</span>
                <span className="text-[13px]" style={{ color: GRAY }}>{option.hint}</span>
              </span>
              {on && <span className="absolute right-2.5 top-2.5"><Check22 on /></span>}
            </button>
          );
        })}
      </div>
      {edit && <SaveBar disabled={!picked} onSave={() => picked && onPick(picked)} />}
    </>
  );
}

function goalTint(goal: string) {
  if (goal === "lose-fat") return "#FFEDE0";
  if (goal === "build-muscle") return "#EDE4FF";
  if (goal === "eat-healthier") return "#DCFCE7";
  return "#E0F2FE";
}

function DietStep({ teen, value, onPick, goalLine, edit }: { teen: boolean; value?: string; onPick: (value: string) => void; goalLine?: React.ReactNode; edit: boolean }) {
  const { picked, tap } = useTapThenGo(value, onPick, edit);
  return (
    <>
      <Title title="How do you eat?" sub="Choose the approach that fits you best." />
      {goalLine && <p className="-mt-3 mb-5 text-[13px] text-[var(--new-muted)]">{goalLine}</p>}
      <SingleOptionList options={mealDietOptions(teen)} picked={picked} onPick={tap} label="Eating style" />
      {edit && <SaveBar disabled={!picked} onSave={() => picked && onPick(picked)} />}
    </>
  );
}

function RhythmStep({ teen, value, onPick, edit }: { teen: boolean; value?: string; onPick: (value: string) => void; edit: boolean }) {
  const { picked, tap } = useTapThenGo(value, onPick, edit);
  return (
    <>
      <Title title="How do you like to eat across the day?" sub="Pick the rhythm that feels easiest to keep." />
      <SingleOptionList options={mealRhythmOptions(teen)} picked={picked} onPick={tap} label="Meals across the day" />
      {edit && <SaveBar disabled={!picked} onSave={() => picked && onPick(picked)} />}
    </>
  );
}

function SingleOptionList({ options, picked, onPick, label }: { options: MealOption[]; picked?: string; onPick: (value: string) => void; label: string }) {
  return (
    <div className="flex flex-col gap-2.5" role="radiogroup" aria-label={label}>
      {options.map((option) => {
        const on = picked === option.value;
        return (
          <button key={option.value} type="button" role="radio" aria-checked={on} onClick={() => onPick(option.value)} className="flex min-h-16 items-center gap-3 rounded-[16px] bg-white px-4 py-2 text-left" style={{ boxShadow: on ? ON_RING : CARD_RING }}>
            <span className="text-[24px]" aria-hidden>{option.emoji}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] font-extrabold">{option.label}</span>
              <span className="text-[13px] leading-snug" style={{ color: GRAY }}>{option.hint}</span>
            </span>
            {on && <Check22 on />}
          </button>
        );
      })}
    </div>
  );
}

function RestrictionsStep({ initial, onContinue, edit }: { initial?: string[]; onContinue: (picked: string[]) => void; edit: boolean }) {
  const [picked, setPicked] = useState<string[]>(initial ?? []);
  const toggle = (option: string) => setPicked((current) => toggleMealRestriction(current, option));
  return (
    <>
      <Title title="Any allergies or restrictions?" sub="We'll never show plans with these. Always check labels when you shop." />
      <div className="flex flex-col gap-5">
        <RestrictionSection title="Allergies" options={ALLERGIES} picked={picked} onToggle={toggle} />
        <RestrictionSection title="Restrictions" options={RESTRICTIONS} picked={picked} onToggle={toggle} />
        <div className="flex flex-wrap gap-2">
          <SelectChip option={NONE} on={picked.includes(NONE)} onToggle={() => toggle(NONE)} />
        </div>
      </div>
      <BottomBar>
        <Primary disabled={picked.length === 0} onClick={() => onContinue(picked)}>{edit ? "Save" : "Continue"}</Primary>
      </BottomBar>
    </>
  );
}

function RestrictionSection({ title, options, picked, onToggle }: { title: string; options: string[]; picked: string[]; onToggle: (option: string) => void }) {
  return (
    <section>
      <h2 className="mb-2.5 text-[12px] font-extrabold uppercase tracking-[0.6px]" style={{ color: "#78716C" }}>{title}</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label={title}>
        {options.map((option) => <SelectChip key={option} option={option} on={picked.includes(option)} onToggle={() => onToggle(option)} />)}
      </div>
    </section>
  );
}

function DislikesStep({ initial, avoid, onContinue, edit }: { initial?: string[]; avoid: string[]; onContinue: (picked: string[]) => void; edit: boolean }) {
  const [picked, setPicked] = useState<string[]>(() => cleanDislikes(initial ?? [], avoid));
  const [query, setQuery] = useState("");
  const visible = visibleFoods(query, avoid);
  const toggle = (food: string) => setPicked((current) => (current.includes(food) ? current.filter((item) => item !== food) : [...current, food]));
  return (
    <>
      <Title title="Anything you don't like?" sub="Pick anything you'd rather skip. This one's optional." />
      <div className="new-social-search mb-4">
        <Search size={18} aria-hidden />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search foods" aria-label="Search foods" />
        {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear food search" className="flex h-8 w-8 items-center justify-center"><X size={17} /></button>}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Foods you don't like">
        {visible.map((food) => <SelectChip key={food} option={food} on={picked.includes(food)} onToggle={() => toggle(food)} />)}
      </div>
      {visible.length === 0 && <p className="py-8 text-center text-[14px]" style={{ color: GRAY }}>No foods match “{query}”.</p>}
      <BottomBar>
        <Primary onClick={() => onContinue(picked)}>{edit ? "Save" : picked.length === 0 ? "Skip" : "Continue"}</Primary>
      </BottomBar>
    </>
  );
}

function SelectChip({ option, on, onToggle }: { option: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onToggle}
      className="flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[14px] font-semibold"
      style={{ background: on ? "#EDE4FF" : "#FFFFFF", borderColor: on ? PURPLE : "#E7E3DE", color: on ? "#6D28D9" : INK }}
    >
      {on && <Check size={14} strokeWidth={3} aria-hidden />}
      {option}
    </button>
  );
}

function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-[55] px-4 pt-6" style={{ paddingBottom: ABOVE_HOME, background: `linear-gradient(to bottom, rgba(245,242,236,0), ${BG} 40%)`, fontFamily: FONT }}>
      {children}
    </div>
  );
}

function Primary({ children, disabled, onClick }: { children: React.ReactNode; disabled?: boolean; onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useToastAbove(ref);
  return (
    <button ref={ref} type="button" disabled={disabled} onClick={onClick} className="h-[52px] w-full rounded-full text-[17px] font-bold text-white disabled:cursor-not-allowed" style={{ background: disabled ? "#D6D3D1" : PURPLE }}>
      {children}
    </button>
  );
}

function Results({ answers, onClose, onRestart }: { answers: MealAnswers; onClose: () => void; onRestart: () => void }) {
  const router = useRouter();
  const { data: plans, isLoading } = useMealPlans();
  const match = useMemo(() => (plans ? matchMealPlans(plans, answers) : null), [plans, answers]);
  // The meal plan page is a later phase (roadmap); reachable only while the flag is on.
  const open = (p: MealPlan) => router.history.push(`/meal-plans/${p.slug}`);
  if (isLoading) return <p className="mt-10 text-center text-[14px] font-semibold" style={{ color: GRAY }}>Finding your plans…</p>;
  if (!match) {
    return (
      <>
        <div className="-mr-2 mb-3 flex items-center justify-end">
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center"><X size={22} /></button>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center px-4 pb-20 text-center">
          <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full text-[30px]" style={{ background: "#EDE4FF" }} aria-hidden>🍽️</span>
          <h1 className="text-[22px] font-extrabold leading-tight tracking-[-0.3px] text-balance">No plan fits all your answers yet</h1>
          <p className="mt-1.5 text-[14px] leading-snug" style={{ color: GRAY }}>Try changing how you eat across the day.</p>
        </div>
        <BottomBar>
          <Primary onClick={onRestart}>Change answers</Primary>
        </BottomBar>
      </>
    );
  }
  const { best, also, dropped } = match;
  const note = mealDroppedNote(dropped, answers);
  return (
    <>
      <div className="-mr-2 mb-3 flex items-center justify-between">
        <span className="text-[12px] font-extrabold tracking-[0.6px]" style={{ color: PURPLE }}>YOUR BEST MATCH</span>
        <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center"><X size={22} /></button>
      </div>
      {note && <p className="mb-3 text-[13px]" style={{ color: GRAY }}>{note}</p>}
      <button type="button" onClick={() => open(best.plan)} className="relative block h-[296px] w-full overflow-hidden rounded-[18px] text-left" aria-label={`Best match: ${best.plan.name}`}>
        <Cover plan={best.plan} className="absolute inset-0 h-full w-full" />
        <span className="absolute inset-0" style={{ background: "linear-gradient(to bottom, rgba(10,10,10,0) 20%, rgba(10,10,10,.85) 100%)" }} />
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-4 text-white">
          <span className="text-[24px] font-extrabold leading-tight tracking-[-0.4px]">{best.plan.name}</span>
          <span className="text-[14px]">{mealMetaLine(best.plan)}</span>
          {best.why.length > 0 && (
            <span className="mt-1.5 flex flex-wrap gap-1.5">
              {best.why.map((tag) => (
                <span key={tag} className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "rgba(20,18,24,.55)" }}>
                  <Check size={13} strokeWidth={3} aria-hidden />{tag}
                </span>
              ))}
            </span>
          )}
        </span>
      </button>
      {also.length > 0 && (
        <section id="meal-quiz-also" className="mt-6 flex scroll-mt-4 flex-col gap-2.5">
          <h2 className="text-[12px] font-extrabold tracking-[0.6px]" style={{ color: "#78716C" }}>ALSO A GOOD FIT</h2>
          {also.map((r) => (
            <button key={r.plan.slug} type="button" onClick={() => open(r.plan)} className="flex w-full items-center gap-3 rounded-[16px] bg-white p-2.5 text-left">
              <Cover plan={r.plan} className="h-16 w-16 shrink-0 rounded-[12px]" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[16px] font-bold leading-tight">{r.plan.name}</span>
                {r.plan.tags.length > 0 && <span className="text-[13px]" style={{ color: GRAY }}>{r.plan.tags.join(" · ")}</span>}
              </span>
              <ChevronRight size={20} className="shrink-0" style={{ color: "#A8A29E" }} aria-hidden />
            </button>
          ))}
        </section>
      )}
      <BottomBar>
        <Primary onClick={() => open(best.plan)}>See this plan</Primary>
        <button type="button" onClick={() => document.getElementById("meal-quiz-also")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="mt-1 flex h-11 w-full items-center justify-center text-[15px] font-bold" style={{ color: PURPLE }}>
          Browse all plans with my answers
        </button>
      </BottomBar>
    </>
  );
}

function Cover({ plan, className }: { plan: MealPlan; className: string }) {
  return (
    <span className={`block overflow-hidden ${className}`} style={{ background: "#ECE8E1" }}>
      {plan.coverUrl && <img src={plan.coverUrl} alt="" decoding="async" className="h-full w-full object-cover" />}
    </span>
  );
}
