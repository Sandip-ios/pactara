import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExerciseThumb } from "@/components/workout/WorkoutBits";
import { useStartWorkout } from "@/components/workout/useStartWorkout";
import { MY_WORKOUTS_KEY, useExerciseDetail, useMyWorkouts, type LibraryExercise } from "@/lib/exercise-library";
import { saveBuiltWorkout } from "@/lib/lifts.functions";
import { defaultSets } from "@/lib/workout-builder";
import { angleOf, anglesOf, GROUP_LABEL } from "@/lib/muscle-angles";
import { angleCard, angleCardGroup, EQUIPMENT_NAME, exerciseMuscleText, roundOut, type Understood } from "@/lib/exercise-search";
import { NewSheet, NewSheetButton, NewSheetChevron, NewSheetIcon, NewSheetRow } from "./NewSheet";
import { newToast } from "./new-toast";

const PAGE = 20;
const cap = (s: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

/** EXERCISES: angle card for a muscle group, otherwise the top 3; See all expands inline. */
export function DiscoverExerciseResults({ results, library, understood, onOpened }: { results: LibraryExercise[]; library: LibraryExercise[]; understood: Understood; onOpened: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<LibraryExercise | null>(null);
  const [adding, setAdding] = useState<LibraryExercise | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const group = angleCardGroup(understood);
  const blocks = group ? angleCard(results, group, understood.equipment) : [];
  useEffect(() => {
    if (!expanded || !sentinel.current) return;
    const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting) setShown((n) => n + PAGE); }, { rootMargin: "400px" });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [expanded, shown]);
  if (!results.length) return null;
  const openEx = (e: LibraryExercise) => { onOpened(); setOpen(e); };
  const seeAll = `See all ${results.length}`;
  return (
    <div>
      <div className="p5-group-heading">
        <h2>EXERCISES</h2>
        {!blocks.length && results.length > 3 && !expanded && (
          <Button variant="ghost" className="p5-link text-[13px]" onClick={() => setExpanded(true)}>{seeAll}</Button>
        )}
      </div>
      {understood.angle && (
        <p className="px-4 pb-1 text-[13px] text-[var(--new-muted)]">{understood.angle.short}: {understood.angle.hint}</p>
      )}
      {blocks.length > 0 && group ? (
        <div className="p5-angle-card">
          <h3>Hit {GROUP_LABEL[group].toLowerCase()} from every angle</h3>
          <p className="p5-angle-sub">Pick one from each for a complete {GROUP_LABEL[group].toLowerCase()} day.</p>
          {blocks.map((b) => (
            <div key={b.angle.key} className="p5-angle-block">
              <p className="p5-angle-label"><strong>{anglesOf(group).indexOf(b.angle) + 1} · {b.angle.label}</strong> <span>{b.angle.hint}</span></p>
              {b.exercises.map((e) => <ExerciseRow key={e.id} e={e} onOpen={() => openEx(e)} onAdd={() => setAdding(e)} card />)}
            </div>
          ))}
          {!expanded && (
            <div className="flex justify-end">
              <Button variant="ghost" className="p5-link h-11 text-[13px]" onClick={() => setExpanded(true)}>{seeAll} <ChevronRight size={14} /></Button>
            </div>
          )}
        </div>
      ) : null}
      {(blocks.length ? (expanded ? results.slice(0, shown) : []) : results.slice(0, expanded ? shown : 3)).map((e) => (
        <ExerciseRow key={e.id} e={e} onOpen={() => openEx(e)} />
      ))}
      {expanded && shown < results.length && <div ref={sentinel} className="h-4" />}
      {open && <ExerciseSheet ex={open} library={library} onClose={() => setOpen(null)} onOpen={setOpen} />}
      {adding && <AddToWorkoutSheet ex={adding} onClose={() => setAdding(null)} />}
    </div>
  );
}

function ExerciseRow({ e, onOpen, onAdd, card = false }: { e: LibraryExercise; onOpen: () => void; onAdd?: () => void; card?: boolean }) {
  return (
    <div className={card ? "p5-result p5-angle-row" : "p5-result"}>
      <Button variant="ghost" className="p5-result-main" onClick={onOpen}>
        <ExerciseThumb name={e.name} primary={e.primary} image={e.imageStart} size={card ? 44 : 52} radius={12} />
        <span className="min-w-0 flex-1">
          <strong className="line-clamp-2">{e.name}</strong>
          <small><span className="p5-muscle">{exerciseMuscleText(e)}</span> · {EQUIPMENT_NAME[e.equipment] ?? cap(e.equipment)}</small>
        </span>
        {!onAdd && <ChevronRight />}
      </Button>
      {onAdd && (
        <Button variant="ghost" className="p5-add" aria-label={`Add ${e.name} to a workout`} onClick={onAdd}><Plus size={18} /></Button>
      )}
    </div>
  );
}

/** One exercise: start/finish, which part of the muscle, round-out picks, first steps, Add to a workout. */
export function ExerciseSheet({ ex, library, onClose, onOpen }: { ex: LibraryExercise; library: LibraryExercise[]; onClose: () => void; onOpen: (e: LibraryExercise) => void }) {
  const detail = useExerciseDetail(ex.id);
  const [allSteps, setAllSteps] = useState(false);
  const [adding, setAdding] = useState<LibraryExercise | null>(null);
  const focus = angleOf(ex.focus);
  const steps = detail.data?.instructions ?? [];
  const others = roundOut(library, ex);
  const muscle = focus ? GROUP_LABEL[focus.group].toUpperCase() : "";
  return (
    <NewSheet open onOpenChange={(v) => { if (!v) onClose(); }} title={ex.name} hideTitle large>
      <div className={`p5-ex-images ${ex.imagePeak ? "" : "single"}`}>
        {[ex.imageStart, ex.imagePeak].filter(Boolean).map((src, i) => (
          <figure key={i} style={{ background: ex.imageBg ?? "#D3EFFA" }}>
            <img src={src!} alt={`${ex.name} ${i ? "finish" : "start"}`} />
            {ex.imagePeak && <figcaption>{i ? "Finish" : "Start"}</figcaption>}
          </figure>
        ))}
      </div>
      <h2 className="mt-4 text-[22px] font-extrabold text-[var(--new-ink)]">{ex.name}</h2>
      <p className="mt-1 text-[14px] text-[var(--new-muted)]">{[EQUIPMENT_NAME[ex.equipment] ?? cap(ex.equipment), cap(ex.difficulty)].filter(Boolean).join(" · ")}</p>
      {focus && (
        <>
          <p className="p5-ex-kicker">WHICH PART OF YOUR {muscle}</p>
          <div className="p5-seg" style={{ gridTemplateColumns: `repeat(${anglesOf(focus.group).length}, minmax(0, 1fr))` }}>
            {anglesOf(focus.group).map((a) => (
              <div key={a.key} className={a.key === focus.key ? "on" : ""}>
                <strong>{a.key === focus.key && <Check size={13} />}{a.label}</strong>
                <span>{a.key === focus.key ? "this one" : a.hint}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[14px] leading-[1.45] text-[var(--new-muted)]">{focus.why}</p>
        </>
      )}
      {others.length > 0 && (
        <>
          <p className="p5-ex-kicker">ROUND OUT YOUR {muscle}</p>
          {others.map(({ angle, exercise }) => (
            <div key={angle.key} className="p5-round">
              <Button variant="ghost" className="p5-result-main" onClick={() => onOpen(exercise)}>
                <ExerciseThumb name={exercise.name} primary={exercise.primary} image={exercise.imageStart} size={44} radius={12} />
                <span className="min-w-0 flex-1">
                  <em>{angle.label.toUpperCase()}</em>
                  <strong className="line-clamp-2">{exercise.name}</strong>
                </span>
              </Button>
              <Button variant="ghost" className="p5-add" aria-label={`Add ${exercise.name} to a workout`} onClick={() => setAdding(exercise)}><Plus size={18} /></Button>
            </div>
          ))}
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
      <div className="p5-ex-sticky">
        <NewSheetButton className="mt-0" onClick={() => setAdding(ex)}>Add to a workout</NewSheetButton>
      </div>
      {adding && <AddToWorkoutSheet ex={adding} onClose={() => setAdding(null)} />}
    </NewSheet>
  );
}

/** Start a new workout with it, or append it to the end of one of my saved workouts. */
export function AddToWorkoutSheet({ ex, onClose }: { ex: LibraryExercise; onClose: () => void }) {
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const mine = useMyWorkouts();
  const starter = useStartWorkout();
  const save = useServerFn(saveBuiltWorkout);
  const qc = useQueryClient();
  const item = { exerciseId: ex.id, sets: defaultSets(ex.equipment) };
  return (
    <NewSheet open onOpenChange={(v) => { if (!v) onClose(); }} title={saved ? "Add to a saved workout" : "Add to a workout"} subtitle={ex.name}>
      {!saved ? (
        <>
          <NewSheetRow leading={<NewSheetIcon tone="primary"><Plus /></NewSheetIcon>} title="Start a new workout with this" subtitle="Opens the logger with this exercise" trailing={<NewSheetChevron />} disabled={busy}
            onClick={async () => { setBusy(true); try { await starter.startSaved({ id: null, name: ex.name, exercises: [item] }); } catch { newToast("Couldn't start the workout. Try again."); setBusy(false); } }} />
          <NewSheetRow leading={<NewSheetIcon><Check /></NewSheetIcon>} title="Add to a saved workout" subtitle="Goes at the end" trailing={<NewSheetChevron />} onClick={() => setSaved(true)} />
        </>
      ) : mine.isPending ? (
        <p className="py-6 text-center text-[14px] text-[var(--new-muted)]">Loading your workouts…</p>
      ) : !(mine.data ?? []).length ? (
        <p className="py-6 text-center text-[14px] text-[var(--new-muted)]">You have no saved workouts yet.</p>
      ) : (
        (mine.data ?? []).map((w) => (
          <NewSheetRow key={w.id} title={w.name} subtitle={`${w.exercises.length} ${w.exercises.length === 1 ? "exercise" : "exercises"}`} disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await save({ data: { workoutId: w.id, name: w.name, exercises: [...w.exercises, item] } });
                await qc.invalidateQueries({ queryKey: MY_WORKOUTS_KEY });
                newToast(`Added to ${w.name}`, { success: true });
                onClose();
              } catch {
                newToast("Couldn't add it. Try again.");
                setBusy(false);
              }
            }} />
        ))
      )}
    </NewSheet>
  );
}
