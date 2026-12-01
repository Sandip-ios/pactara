import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExerciseThumb } from "@/components/workout/WorkoutBits";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { MY_WORKOUTS_KEY, useExerciseDetail, useMyWorkouts, type LibraryExercise } from "@/lib/exercise-library";
import { saveBuiltWorkout } from "@/lib/lifts.functions";
import { newItemDose, pillText } from "@/lib/new-workout-builder";
import { partOf } from "@/lib/muscle-parts";
import { alsoIn, equipmentName, trainsTags, type SearchLayout, type SearchTab } from "@/lib/exercise-search";
import { addedToast, appendPicks, chipSub, coverageLine, coveredTabs, defaultWorkoutName, pickItem, pickNumber, tabLabelsOf } from "@/lib/search-selection";
import { NewSheet, NewSheetButton, NewSheetChevron, NewSheetIcon, NewSheetRow } from "./NewSheet";
import { newToast } from "./new-toast";
import { ExerciseDemo } from "./ExerciseDemo";
import { workoutPageKey } from "./NewWorkoutPage";

type Tabs = Extract<SearchLayout<LibraryExercise>, { kind: "tabs" }>;
const PAGE = 20;
const cap = (s: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

/** One exercise: thumbnail + name open details; the circle only picks. */
export function PickRow({ e, n, also, onOpen, onToggle }: { e: LibraryExercise; n: number | null; also?: string[]; onOpen: () => void; onToggle: () => void }) {
  return (
    <div className={`p7-row${n ? " on" : ""}`}>
      <Button variant="ghost" className="p7-row-main" onClick={onOpen}>
        <ExerciseThumb name={e.name} primary={e.primary} image={e.imageStart} size={46} radius={12} />
        <span className="min-w-0 flex-1">
          <strong className="line-clamp-2">{e.name}</strong>
          <small>
            <span>{equipmentName(e.equipment)}</span>
            {!!also?.length && <em className="p7-also">+ {also.join(", ")}</em>}
          </small>
        </span>
      </Button>
      <Button variant="ghost" className="p7-pick" aria-pressed={!!n} aria-label={n ? `Remove ${e.name}` : `Select ${e.name}`} onClick={onToggle}>
        <span className={n ? "on" : ""} aria-hidden>{n ?? ""}</span>
      </Button>
    </div>
  );
}

/** Tab row + All / part (or muscle) tabs for a muscle search. `after` renders below the All tab (workouts, people, plans, meals). */
export function MuscleResults({ layout, picked, onToggle, onOpen, after }: { layout: Tabs; picked: string[]; onToggle: (id: string) => void; onOpen: (e: LibraryExercise) => void; after: React.ReactNode }) {
  const [tab, setTab] = useState(layout.initial);
  useEffect(() => setTab(layout.initial), [layout.initial, layout.title]);
  const covered = coveredTabs(layout.tabs, picked);
  const current = layout.tabs.find((t) => t.key === tab) ?? null;
  const tabRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabRow.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [tab]);
  const rows = (t: SearchTab<LibraryExercise>, list: LibraryExercise[]) =>
    list.map((e) => <PickRow key={e.id} e={e} n={pickNumber(picked, e.id)} also={alsoIn(layout.tabs, e, t.key)} onOpen={() => onOpen(e)} onToggle={() => onToggle(e.id)} />);
  return (
    <div>
      <div ref={tabRow} className="p7-tabs" role="tablist">
        {[{ key: "all", label: "All" }, ...layout.tabs].map((t) => (
          <Button key={t.key} variant="ghost" role="tab" aria-selected={tab === t.key} className={tab === t.key ? "on" : ""} onClick={() => setTab(t.key)}>
            {covered.includes(t.key) && <Check size={16} strokeWidth={3} className="p7-tab-check" aria-label="Covered" />}
            {t.label}
          </Button>
        ))}
      </div>
      {current ? (
        <>
          <p className="p7-intro"><strong>{current.label}:</strong> {current.about}</p>
          {current.note && <p className="p7-note">{current.note}</p>}
          <div className="p7-list">{rows(current, current.exercises)}</div>
        </>
      ) : (
        <>
          <p className="p7-intro"><strong>{layout.intro.bold}</strong>{layout.intro.rest}</p>
          {layout.tabs.map((t) => (
            <section key={t.key}>
              <div className="p7-head">
                <h3>{t.label} <span>{t.tag}</span></h3>
                {t.exercises.length > 3 && (
                  <Button variant="ghost" className="p5-link text-[14px]" onClick={() => setTab(t.key)}>See all {t.exercises.length}</Button>
                )}
              </div>
              {t.note && <p className="p7-note">{t.note}</p>}
              {rows(t, t.exercises.slice(0, 3))}
            </section>
          ))}
          {after}
        </>
      )}
    </div>
  );
}

/** EXERCISES on a non-muscle search: top 3, See all expands inline; same rows and picking. */
export function PlainExerciseResults({ results, picked, onToggle, onOpen }: { results: LibraryExercise[]; picked: string[]; onToggle: (id: string) => void; onOpen: (e: LibraryExercise) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded || !sentinel.current) return;
    const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting) setShown((n) => n + PAGE); }, { rootMargin: "400px" });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [expanded, shown]);
  if (!results.length) return null;
  return (
    <div>
      <div className="p5-group-heading">
        <h2>EXERCISES</h2>
        {results.length > 3 && !expanded && (
          <Button variant="ghost" className="p5-link text-[13px]" onClick={() => setExpanded(true)}>See all {results.length}</Button>
        )}
      </div>
      {results.slice(0, expanded ? shown : 3).map((e) => (
        <PickRow key={e.id} e={e} n={pickNumber(picked, e.id)} onOpen={() => onOpen(e)} onToggle={() => onToggle(e.id)} />
      ))}
      {expanded && shown < results.length && <div ref={sentinel} className="h-4" />}
    </div>
  );
}

/** Bottom tray once something is picked. Hides the tab bar while it's up. */
export function PickTray({ picks, layout, onToggle, onClear, onAdd }: { picks: LibraryExercise[]; layout: Tabs | null; onToggle: (id: string) => void; onClear: () => void; onAdd: () => void }) {
  useHideBottomTabs(picks.length > 0, false);
  if (!picks.length) return null;
  const ids = picks.map((p) => p.id);
  const cov = layout ? coverageLine(layout.tabs, ids, layout.noun, layout.possessive) : null;
  const n = picks.length;
  return (
    <div className="p7-tray" role="region" aria-label="Selected exercises">
      <span className="p7-handle" aria-hidden />
      <div className="flex items-center justify-between gap-3">
        <strong className="text-[18px] font-extrabold">{n} {n === 1 ? "exercise" : "exercises"} selected</strong>
        <Button variant="ghost" className="p7-clear" onClick={onClear}>Clear</Button>
      </div>
      {cov && (
        <p className={`p7-cov${cov.done ? " done" : ""}`}>
          {cov.done && <Check size={15} strokeWidth={3} aria-hidden />}
          {cov.text}
        </p>
      )}
      <div className="p7-chips">
        {picks.map((e, i) => (
          <span key={e.id} className="p7-chip">
            <b aria-hidden>{i + 1}</b>
            <span className="min-w-0">
              <strong className="block truncate">{e.name}</strong>
              <small className="block truncate">{chipSub(layout ? tabLabelsOf(layout.tabs, e.id) : [], equipmentName(e.equipment))}</small>
            </span>
            <Button variant="ghost" className="p7-chip-x" aria-label={`Remove ${e.name}`} onClick={() => onToggle(e.id)}><X size={16} /></Button>
          </span>
        ))}
      </div>
      <NewSheetButton className="mt-3" onClick={onAdd}>Add {n} to a workout</NewSheetButton>
    </div>
  );
}

/** One exercise: demo, what it trains, first steps; footer picks or unpicks it. */
export function ExerciseSheet({ ex, selected, onToggle, onClose }: { ex: LibraryExercise; selected: boolean; onToggle: () => void; onClose: () => void }) {
  const detail = useExerciseDetail(ex.id);
  const [allSteps, setAllSteps] = useState(false);
  const steps = detail.data?.instructions ?? [];
  const tags = trainsTags(ex);
  const why = partOf(ex.parts[0])?.why;
  return (
    <NewSheet open onOpenChange={(v) => { if (!v) onClose(); }} title={ex.name} hideTitle large scrollBody footer={
      <div className="-mx-5 border-t border-[var(--new-divider)] bg-[var(--new-white)] px-5 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <NewSheetButton secondary={selected} className="mt-0" onClick={onToggle}>
          {selected ? <><Check size={18} strokeWidth={3} /> Selected · tap to remove</> : "Select this exercise"}
        </NewSheetButton>
      </div>
    }>
      <ExerciseDemo ex={ex} fit="contain" className="h-[220px] rounded-[16px]" />
      <h2 className="mt-4 text-[22px] font-extrabold leading-tight text-[var(--new-ink)]">{ex.name}</h2>
      <p className="mt-1 text-[14px] text-[var(--new-muted)]">{[equipmentName(ex.equipment), cap(ex.difficulty)].filter(Boolean).join(" · ")}</p>
      {tags.length > 0 && (
        <>
          <p className="p5-ex-kicker">TRAINS</p>
          <TrainsTags tags={tags} />
          {why && <p className="mt-2 text-[14px] leading-[1.45] text-[var(--new-muted)]">{why}</p>}
        </>
      )}
      {steps.length > 0 && (
        <>
          <p className="p5-ex-kicker">HOW TO DO IT</p>
          <ol className="p5-steps">
            {(allSteps ? steps : steps.slice(0, 3)).map((s, i) => <li key={i}><span>{i + 1}</span>{s}</li>)}
          </ol>
          {!allSteps && steps.length > 3 && (
            <Button variant="ghost" className="p5-link h-11 text-[14px]" onClick={() => setAllSteps(true)}>Show all {steps.length} steps</Button>
          )}
        </>
      )}
    </NewSheet>
  );
}

/** Small purple "Biceps · Long head" tags. */
export function TrainsTags({ tags }: { tags: string[] }) {
  return <div className="flex flex-wrap gap-2">{tags.map((t) => <span key={t} className="p7-trains">{t}</span>)}</div>;
}

const TILES = ["#EDE4FF", "#FFEDD5", "#DCFCE7", "#E0F2FE", "#FCE7F3"];

/** "Add N exercises to…": a new workout (named first) or the end of a saved one. */
export function AddPicksSheet({ picks, layout, onClose, onAdded }: { picks: LibraryExercise[]; layout: Tabs | null; onClose: () => void; onAdded: () => void }) {
  const [naming, setNaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const mine = useMyWorkouts();
  const save = useServerFn(saveBuiltWorkout);
  const qc = useQueryClient();
  const items = useMemo(() => picks.map((e) => pickItem(e.id, newItemDose(e.logType))), [picks]);
  const n = picks.length;
  if (naming) return <NameWorkoutSheet picks={picks} layout={layout} onClose={onClose} onSaved={onAdded} />;
  return (
    <NewSheet open onOpenChange={(v) => { if (!v) onClose(); }} title={`Add ${n} ${n === 1 ? "exercise" : "exercises"} to…`} subtitle={picks.map((p) => p.name).join(", ")} scrollBody>
      <NewSheetRow leading={<NewSheetIcon><Plus /></NewSheetIcon>} title="Save as a new workout" subtitle="Name it, then start it when you're ready" trailing={<NewSheetChevron />} onClick={() => setNaming(true)} className="border-b-0" />
      {(mine.data ?? []).length > 0 && <p className="p5-ex-kicker">YOUR WORKOUTS</p>}
      {mine.isPending ? (
        <p className="py-4 text-center text-[14px] text-[var(--new-muted)]">Loading your workouts…</p>
      ) : (
        (mine.data ?? []).map((w, i) => (
          <NewSheetRow key={w.id} leading={<span className="h-10 w-10 shrink-0 rounded-[12px]" style={{ background: TILES[i % TILES.length] }} />} title={w.name} subtitle={`${w.exercises.length} ${w.exercises.length === 1 ? "exercise" : "exercises"}`} trailing={<NewSheetChevron />} disabled={busy}
            onClick={async () => {
              const r = appendPicks(w.exercises, items);
              const skippedNames = r.skipped.map((id) => picks.find((p) => p.id === id)?.name ?? "").filter(Boolean);
              setBusy(true);
              try {
                if (r.added.length) {
                  await save({ data: { workoutId: w.id, name: w.name, exercises: r.items } });
                  await qc.invalidateQueries({ queryKey: MY_WORKOUTS_KEY });
                  qc.removeQueries({ queryKey: workoutPageKey(w.id) });
                }
                newToast(addedToast(w.name, r.added.length, skippedNames), { success: r.added.length > 0 });
                onAdded();
              } catch {
                newToast("Couldn't add them. Try again.");
                setBusy(false);
              }
            }} />
        ))
      )}
    </NewSheet>
  );
}

/** Name it, then save; opens the saved workout. Never starts it. */
function NameWorkoutSheet({ picks, layout, onClose, onSaved }: { picks: LibraryExercise[]; layout: Tabs | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(defaultWorkoutName(layout?.title ?? null));
  const [busy, setBusy] = useState(false);
  const save = useServerFn(saveBuiltWorkout);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const ids = picks.map((p) => p.id);
  const cov = layout ? coverageLine(layout.tabs, ids, layout.noun, layout.possessive) : null;
  const n = picks.length;
  const kicker = [`${n} ${n === 1 ? "EXERCISE" : "EXERCISES"}`, cov ? (cov.done ? `HITS ALL ${cov.total} ${layout!.noun.toUpperCase()}` : `${cov.covered} OF ${cov.total} ${layout!.noun.toUpperCase()}`) : null].filter(Boolean).join(" · ");
  const ok = name.trim().length > 0 && !busy;
  const submit = async () => {
    if (!ok) return;
    setBusy(true);
    try {
      const { workout } = await save({ data: { name: name.trim(), exercises: picks.map((e) => pickItem(e.id, newItemDose(e.logType))) } });
      void qc.invalidateQueries({ queryKey: MY_WORKOUTS_KEY });
      newToast("Saved to your workouts", { success: true });
      onSaved();
      void navigate({ to: "/workouts/$workoutId", params: { workoutId: workout.id } });
    } catch {
      newToast("Couldn't save the workout. Try again.");
      setBusy(false);
    }
  };
  return (
    <NewSheet open onOpenChange={(v) => { if (!v) onClose(); }} title="Name your workout" subtitle="You can change exercises, sets and reps later." scrollBody footer={
      <div className="-mx-5 bg-[var(--new-white)] px-5 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <NewSheetButton className="mt-0" disabled={!ok} onClick={() => void submit()}>Save workout</NewSheetButton>
      </div>
    }>
      <input className="p7-name" aria-label="Workout name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void submit(); }} />
      <p className="p5-ex-kicker">{kicker}</p>
      <div className="p7-name-list">
        {picks.map((e) => {
          const labels = layout ? tabLabelsOf(layout.tabs, e.id) : [];
          return (
            <div key={e.id} className="p7-name-row">
              <ExerciseThumb name={e.name} primary={e.primary} image={e.imageStart} size={40} radius={10} />
              <span className="min-w-0 flex-1">
                <strong className="block truncate">{e.name}</strong>
                <small className="block truncate">{labels.length ? labels.join(" + ") : equipmentName(e.equipment)}</small>
              </span>
              <b>{pillText(newItemDose(e.logType))}</b>
            </div>
          );
        })}
      </div>
    </NewSheet>
  );
}

