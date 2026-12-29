import { Fragment } from "react";
import { Minus, Play, Plus } from "lucide-react";
import { ExerciseThumb } from "@/components/workout/WorkoutBits";
import {
  clampServings,
  creatorCredit,
  creatorNumbers,
  importServings,
  servingsLine,
  hasSections,
  hasEstimatedAmounts,
  ideaChips,
  ideaFoodsLine,
  isMealIdeas,
  importDayLine,
  importKicker,
  isMultiDay,
  importDose,
  importFoodAmount,
  importFoodSections,
  importTotals,
  importWorkoutStats,
  showImportNutrition,
  type ImportExercise,
  type ImportResult,
  type ImportView,
} from "@/lib/instagram-import";
import { circuitName, circuitTitle, MAX_ROUNDS, memberLine, MIN_ROUNDS, sectionsOf, wholeCircuitRounds, type Circuit } from "@/lib/workout-circuit";
import { CircuitIcon } from "../circuit/CircuitBits";
import "./import.css";

/** Reel thumbnails are copied into public storage at import time (Instagram's own links expire and refuse to embed). */
export function reelThumbSrc(path: string | null | undefined): string | null {
  const base = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  return path && base ? `${base}/storage/v1/object/public/instagram-imports/${path}` : null;
}

export function ReelThumb({ path, width, height, radius, play = false, className = "" }: { path: string | null | undefined; width: number; height: number; radius: number; play?: boolean; className?: string }) {
  const src = reelThumbSrc(path);
  return (
    <span className={`imp-thumb ${className}`} style={{ width, height, borderRadius: radius }}>
      {src && <img src={src} alt="" loading="eager" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
      {play && <span className="imp-play" aria-hidden><Play size={14} fill="currentColor" /></span>}
    </span>
  );
}

const fmt = (n: number | null, unit = "") => (n == null ? "–" : `${n.toLocaleString("en-US")}${unit}`);

/** Hero card: kicker, title, credit and the reel's own cover for every kind of import. */
export function ImportHero({ view }: { view: ImportView }) {
  const { result } = view;
  const workout = result.kind === "workout";
  const credit = creatorCredit(view.creator);
  return (
    <section className={`imp-hero ${workout ? "is-workout" : "is-meal"}`}>
      <div className="min-w-0 flex-1">
        <p className="imp-kicker">{importKicker(result)}</p>
        <h2>{result.title}</h2>
        {workout && result.muscles.length > 0 && <div className="imp-pills">{result.muscles.map((m) => <span key={m}>{m}</span>)}</div>}
        <p className="imp-credit">
          <span className="imp-ig" aria-hidden />
          <span>{credit ? `${credit} · ` : ""}<a href={view.sourceUrl} target="_blank" rel="noopener noreferrer">View reel</a></span>
        </p>
      </div>
      <ReelThumb path={view.thumbnailUrl} width={62} height={96} radius={12} />
    </section>
  );
}

/** Equal-height stat tiles. Meals show none when there are no numbers to show (always the case under 18); a reel split into days shows its numbers on each day's card instead. */
export function ImportStats({ result }: { result: ImportResult }) {
  if (isMultiDay(result) || isMealIdeas(result)) return null;
  if (result.kind === "workout") {
    const s = importWorkoutStats(result.exercises);
    const rounds = wholeCircuitRounds(result.exercises);
    return <div className="imp-stats is-3"><div><b>{s.exercises}</b><span>Exercises</span></div>{rounds === null ? <div><b>{s.sets}</b><span>Sets</span></div> : <div><b>{rounds}</b><span>{rounds === 1 ? "Round" : "Rounds"}</span></div>}<div><b>{s.minutes}</b><span>Minutes</span></div></div>;
  }
  if (!showImportNutrition(result)) return null;
  const t = importTotals(result.foods);
  return <div className="imp-stats is-4"><div><b>{fmt(t.calories)}</b><span>Cal</span></div><div><b>{fmt(t.protein, " g")}</b><span>Protein</span></div><div><b>{fmt(t.carbs, " g")}</b><span>Carbs</span></div><div><b>{fmt(t.fat, " g")}</b><span>Fat</span></div></div>;
}

/** Batch recipes only: how many servings the recipe makes, and a stepper for how many of them to save (1 up to all of them). */
export function ImportServings({ result, chosen, onChange }: { result: ImportResult; chosen: number; onChange: (n: number) => void }) {
  const max = importServings(result);
  if (max <= 1) return null;
  const count = clampServings(chosen, max);
  return (
    <section className="imp-servings">
      <div className="min-w-0 flex-1"><strong>Servings</strong><small>{servingsLine(result)}</small></div>
      <div className="imp-stepper" role="group" aria-label="Servings to save">
        <button type="button" aria-label="One serving less" disabled={count <= 1} onClick={() => onChange(clampServings(count - 1, max))}><Minus size={18} strokeWidth={2.5} /></button>
        <b aria-live="polite">{count}</b>
        <button type="button" aria-label="One serving more" disabled={count >= max} onClick={() => onChange(clampServings(count + 1, max))}><Plus size={18} strokeWidth={2.5} /></button>
      </div>
    </section>
  );
}

/** "Creator says 580 cal · 55 g protein per serving": only what the reel stated, under the stat tiles. Never shown under 18 (the numbers are stripped before they get here). */
export function ImportCreatorLine({ result }: { result: ImportResult }) {
  const numbers = creatorNumbers(result);
  if (!numbers) return null;
  return <p className="imp-creator"><span className="imp-ig" aria-hidden /><span>Creator says <b>{numbers}</b> per serving</span></p>;
}

/** Changes the rounds of one circuit. */
type OnRounds = (circuitId: string, rounds: number) => void;

function CircuitCard({ exercises, circuit, onRounds }: { exercises: readonly ImportExercise[]; circuit: Circuit; onRounds: OnRounds }) {
  const name = circuitName(exercises.length);
  const { rounds } = circuit;
  return (
    <section className="cir-card" aria-label={circuitTitle(exercises.length, rounds)} data-import-circuit={circuit.id}>
      <div className="cir-head">
        <CircuitIcon />
        <span className="cir-head-text"><strong>{name}</strong><small>{exercises.length === 2 ? "Both" : `All ${exercises.length}`} in a row = 1 round</small></span>
        <div className="cir-stepper" role="group" aria-label={`Rounds of this ${name.toLowerCase()}`}>
          <button type="button" aria-label="One round less" disabled={rounds <= MIN_ROUNDS} onClick={() => onRounds(circuit.id, rounds - 1)}><Minus size={18} /></button>
          <b aria-live="polite">{rounds}</b>
          <button type="button" aria-label="One round more" disabled={rounds >= MAX_ROUNDS} onClick={() => onRounds(circuit.id, rounds + 1)}><Plus size={18} /></button>
        </div>
      </div>
      <ol className="cir-rows">
        {exercises.map((e, i) => (
          <li key={i} className="cir-import-row">
            <ExerciseThumb name={e.name} primary={e.primary} image={e.image} size={48} radius={12} />
            <span className="min-w-0 flex-1"><strong>{e.name}</strong><small>{memberLine(exercises, i, circuit)}</small></span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The numbered exercise rows. Not tappable. */
function ExerciseRows({ exercises, start = 0 }: { exercises: readonly ImportExercise[]; start?: number }) {
  return (
    <ol className="imp-exercises" start={start + 1}>
      {exercises.map((e, i) => (
        <li key={i}>
          <span className="imp-n">{start + i + 1}</span>
          <ExerciseThumb name={e.name} primary={e.primary} image={e.image} size={48} />
          <span className="min-w-0 flex-1"><strong>{e.name}</strong><small>{importDose(e)}</small></span>
        </li>
      ))}
    </ol>
  );
}

/** Meal ideas: the note when amounts were filled in, then one row per meal. Rows are not tappable. */
function MealIdeas({ result }: { result: ImportResult }) {
  if (!isMealIdeas(result)) return null;
  return (
    <>
      {hasEstimatedAmounts(result) && (
        <p className="imp-note" role="note">
          <span aria-hidden>✏️</span>
          <span><b>Amounts are estimated.</b> The reel shows the plates but not the portions, so we filled in typical amounts. You can change them after saving.</span>
        </p>
      )}
      <section className="imp-card">
        <ul className="imp-ideas">
          {result.mealIdeas.map((idea) => {
            const chips = ideaChips(idea);
            return (
              <li key={idea.ideaNumber}>
                <span className="imp-idea-tile" aria-hidden>{idea.emoji}</span>
                <span className="min-w-0 flex-1">
                  <strong>{idea.title}</strong>
                  <small>{ideaFoodsLine(idea)}</small>
                  {(chips.calories || chips.protein) && (
                    <span className="imp-chips">
                      {chips.calories && <span className="is-cal">{chips.calories}</span>}
                      {chips.protein && <span className="is-protein">{chips.protein}</span>}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

/** "What's in it" (meal), one row per meal (meal ideas), the numbered exercise list (workout), or one card per day when the reel splits the workout into days. */
export function ImportBody({ result, onRounds }: { result: ImportResult; onRounds: OnRounds }) {
  if (isMultiDay(result)) {
    return (
      <div className="imp-days">
        {result.days.map((d) => (
          <section key={d.dayNumber} className="imp-day" data-import-day={d.dayNumber}>
            <p className="imp-day-top"><span className="imp-day-pill">DAY {d.dayNumber}</span>{d.focus && <span className="imp-day-focus">{d.focus}</span>}</p>
            <h3>{d.title}</h3>
            <p className="imp-day-line">{importDayLine(d)}</p>
            {sectionsOf(d.exercises).map((part) => part.type === "normal"
              ? <ExerciseRows key={part.start} exercises={part.items} start={part.start} />
              : <div key={part.start} className="my-2"><CircuitCard exercises={part.items} circuit={part.circuit} onRounds={onRounds} /></div>)}
          </section>
        ))}
      </div>
    );
  }
  if (result.kind === "workout") {
    return (
      <>
        {sectionsOf(result.exercises).map((part) => part.type === "normal"
          ? <section key={part.start} className="imp-card"><ExerciseRows exercises={part.items} start={part.start} /></section>
          : <div key={part.start} className="mt-3"><CircuitCard exercises={part.items} circuit={part.circuit} onRounds={onRounds} /></div>)}
      </>
    );
  }
  if (isMealIdeas(result)) return <MealIdeas result={result} />;
  const groups = importFoodSections(result.foods);
  const sectioned = hasSections(groups);
  const numbers = showImportNutrition(result);
  return (
    <section className="imp-card">
      <h3>What's in it</h3>
      <ul className="imp-foods">
        {groups.map((g, gi) => (
          <Fragment key={gi}>
            {sectioned && (
              <li className="imp-section">
                <span><span aria-hidden>{g.emoji}</span> {(g.section ?? "Other").toUpperCase()}</span>
                {numbers && g.calories != null && <small>{g.calories.toLocaleString("en-US")} cal</small>}
              </li>
            )}
            {g.foods.map((f, i) => <li key={i}><span>{f.name}</span><strong>{importFoodAmount(f)}</strong></li>)}
          </Fragment>
        ))}
      </ul>
    </section>
  );
}
