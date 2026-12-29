import { useBack } from "@/lib/use-back";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, MoreHorizontal, Plus, Repeat, Rows3, Trash2 } from "lucide-react";
import { newToast as toast } from "./new-toast";
import { NewConfirm } from "./NewConfirm";
import { NewSheet, NewSheetButton, NewSheetChip, NewSheetRow } from "./NewSheet";
import { workoutPageKey } from "./workout-page-key";
import { ExercisePicker } from "@/components/workout/ExercisePicker";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { uid } from "@/lib/active-workout";
import { MY_WORKOUTS_KEY, useExerciseMap, useLibraryCovering, type LibraryExercise } from "@/lib/exercise-library";
import { saveBuiltWorkout } from "@/lib/lifts.functions";
import { getWorkoutPage } from "@/lib/new-workout.functions";
import { TIP_MAX } from "@/lib/new-workout-view";
import { clampSets, MAX_SETS, MIN_SETS } from "@/lib/workout-builder";
import { fmtDurationShort } from "@/lib/lift-rules";
import {
  builderDirty, builderMinutes, builderSignature, canSaveBuilder, cleanReps, cleanTip, EQUIPMENT_OPTIONS, equipmentFromExercises,
  isEachSide, newItemDose, pillText, savePayload, stepReps, stepTime, timeDose, toggleEach, withDoseKind, type BuilderItem, type BuilderState, type WorkoutEquipment,
} from "@/lib/new-workout-builder";
import { itemSeconds } from "@/lib/workout-dose";
import {
  addCircuit, addToCircuit, circuitName, cleanCircuits, MAX_ROUNDS, MIN_ROUNDS, moveCircuit, moveExercise, REST_STEPS, removeCircuit, restBetweenOf, restoreRemoved,
  restText, roundsText, setCircuit, slotsOf, stepRest, ungroupCircuit, type Slot,
} from "@/lib/workout-circuit";
import "./circuit/circuit.css";
import { useOpenAtTop } from "@/lib/use-open-at-top";

const PURPLE = "#7C3AED";
const PURPLE_INK = "#6D28D9";
const LAVENDER = "#EDE9FE";
const INK = "#1C1917";
const MUTED = "#78716C";
const HAIR = "#F0EDE9";
const WARM = "#F0EDE8";
const BORDER = "#E7E2DA";
const FONT = "Inter, system-ui, sans-serif";

/** New-version workout builder: /workouts/new and /workouts/$id/edit. */
export function NewWorkoutBuilder({ workoutId }: { workoutId?: string }) {
  const pageFn = useServerFn(getWorkoutPage);
  const { data: page, isLoading } = useQuery({
    queryKey: workoutId ? workoutPageKey(workoutId) : ["new-workout-builder-empty"],
    queryFn: () => (workoutId ? pageFn({ data: { id: workoutId } }) : Promise.resolve(null)),
    enabled: !!workoutId,
    staleTime: 30_000,
  });
  const { map, isLoading: libLoading } = useExerciseMap();
  useLibraryCovering(page?.exercises.map((e) => e.exerciseId) ?? []);
  useHideBottomTabs(true, false);
  if (workoutId && (isLoading || libLoading)) return <div className="fixed inset-0" style={{ background: "#F5F2EC" }} />;
  if (workoutId && (!page || !page.isMine || !page.workoutId)) {
    return <div className="fixed inset-0 flex items-center justify-center text-[16px] font-bold" style={{ background: "#F5F2EC", color: INK, fontFamily: FONT }}>This workout isn't available</div>;
  }
  const initial: BuilderState = page?.workoutId
    ? {
        workoutId: page.workoutId,
        name: page.name,
        equipment: page.equipment,
        // Every exercise stays, also one this phone's library does not have yet: saving must never drop it.
        items: page.exercises.map((e) => {
          const it: BuilderItem = { key: uid(), exerciseId: e.exerciseId, sets: e.circuit ? e.circuit.rounds : clampSets(e.sets), reps: e.reps ?? "", tip: e.tip ?? "" };
          if (e.restSeconds != null) it.restSeconds = e.restSeconds;
          if (e.seconds != null) it.seconds = e.seconds;
          if (e.circuit) it.circuit = e.circuit;
          return it;
        }),
      }
    : { workoutId: null, name: "", equipment: null, items: [] };
  return <Builder key={page?.workoutId ?? "new"} initial={initial} map={map} names={new Map(page?.exercises.map((e) => [e.exerciseId, e.name]))} />;
}

function Builder({ initial, map, names }: { initial: BuilderState; map: Map<string, LibraryExercise>; names: ReadonlyMap<string, string | null> }) {
  const nameOf = (id: string) => map.get(id)?.name ?? names.get(id) ?? null;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const scrollRef = useOpenAtTop();
  const saveFn = useServerFn(saveBuiltWorkout);
  const isEdit = !!initial.workoutId;
  const [state, setState] = useState<BuilderState>(initial);
  const initialSig = useMemo(() => builderSignature(initial), [initial]);
  // Equipment follows the exercises until the member picks one (or it was saved).
  const [equipTouched, setEquipTouched] = useState(initial.equipment != null);
  const [picking, setPicking] = useState<null | { to: "end" | "circuit" } | { to: "member"; id: string }>(null);
  // The circuit whose settings are open; `more` adds the two rows of its ••• button.
  const [settings, setSettings] = useState<{ id: string; more: boolean } | null>(null);
  const [doseKey, setDoseKey] = useState<string | null>(null);
  const [tipKey, setTipKey] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const equipment: WorkoutEquipment | null = equipTouched
    ? state.equipment
    : equipmentFromExercises(state.items.map((i) => map.get(i.exerciseId)?.equipment ?? "").filter(Boolean));
  const current: BuilderState = { ...state, equipment };
  const dirty = builderDirty(initialSig, current);
  const ok = canSaveBuilder(current);
  const minutes = builderMinutes(state.items);

  const setItems = (fn: (items: BuilderItem[]) => BuilderItem[]) => setState((s) => ({ ...s, items: fn(s.items) }));
  const patch = (key: string, p: Partial<BuilderItem>) => setItems((items) => items.map((i) => (i.key === key ? { ...i, ...p } : i)));

  const leave = useBack({ to: "/workouts" });
  const cancel = () => (dirty ? setDiscardOpen(true) : leave());

  const remove = (it: BuilderItem) => {
    const before = state.items;
    setItems((items) => cleanCircuits(items.filter((i) => i.key !== it.key)));
    const name = nameOf(it.exerciseId) ?? "exercise";
    toast(`Removed ${name}`, {
      undo: () => setItems((items) => restoreRemoved(items, before, it.key)),
    });
  };

  const addPicked = (picked: LibraryExercise[]) => {
    const to = picking;
    if (to?.to === "circuit" && picked.length < 2) {
      // The picker stays open, so the second one can be added.
      toast("A circuit needs at least 2 exercises. Pick one more.");
      return false;
    }
    setPicking(null);
    const fresh = picked.map((e): BuilderItem => ({ key: uid(), exerciseId: e.id, tip: "", ...newItemDose(e.logType) }));
    setItems((items) => (to?.to === "circuit" ? addCircuit(items, fresh) : to?.to === "member" ? addToCircuit(items, to.id, fresh) : [...items, ...fresh]));
    return true;
  };

  /** A change to a whole circuit that can be taken back. */
  const changeCircuit = (message: string, fn: (items: BuilderItem[]) => BuilderItem[]) => {
    const before = state.items;
    setSettings(null);
    setItems(fn);
    toast(message, { undo: () => setItems(() => before) });
  };

  const save = async () => {
    if (!ok || saving) return;
    setSaving(true);
    setErr(null);
    try {
      const { workout } = await saveFn({ data: savePayload(current) });
      void qc.invalidateQueries({ queryKey: MY_WORKOUTS_KEY });
      qc.removeQueries({ queryKey: workoutPageKey(workout.id) });
      qc.removeQueries({ queryKey: ["workout-share-panel", workout.id] });
      toast(`${workout.name} saved`, { success: true });
      navigate({ to: "/workouts/$workoutId", params: { workoutId: workout.id }, replace: true });
    } catch (e) {
      console.error("[builder] save failed", e);
      setErr("Couldn't save the workout. Check your connection and try again.");
      toast("Couldn't save the workout. Try again.");
    } finally {
      setSaving(false);
    }
  };

  // Drag to reorder: a row moves past its neighbours' midpoints. A circuit's header and footer are rows too, so
  // an exercise dropped between them joins that circuit, and the header's own handle moves the whole circuit.
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const [dragKey, setDragKey] = useState<string | null>(null);
  const latest = useRef(state.items);
  latest.current = state.items;
  const dragged = useRef<{ key: string; before: BuilderItem[] } | null>(null);
  const setRow = (key: string) => (el: HTMLDivElement | null) => { if (el) rowRefs.current.set(key, el); else rowRefs.current.delete(key); };
  const onHandleDown = (key: string) => (e: React.PointerEvent) => {
    e.preventDefault();
    dragged.current = { key, before: state.items };
    setDragKey(key);
  };
  useEffect(() => {
    if (!dragKey) return;
    const middle = (keys: readonly string[]) => {
      const rects = keys.flatMap((k) => rowRefs.current.get(k)?.getBoundingClientRect() ?? []);
      const top = Math.min(...rects.map((r) => r.top));
      return rects.length ? (top + Math.max(...rects.map((r) => r.bottom))) / 2 : null;
    };
    const above = (groups: readonly (readonly string[])[], y: number) => groups.filter((g) => (middle(g) ?? Infinity) < y).length;
    // On the window: the row can move to another card while it is held.
    const move = (e: PointerEvent) => {
      const drag = dragged.current;
      const root = scrollRef.current;
      if (!drag) return;
      const y = e.clientY;
      if (root) {
        const box = root.getBoundingClientRect();
        if (y > box.bottom - 72) root.scrollTop += 8;
        else if (y < box.top + 120) root.scrollTop -= 8;
      }
      setItems((items) => {
        const slots = slotsOf(items);
        if (!drag.key.startsWith("open-")) {
          const original = drag.before.find((i) => i.key === drag.key);
          return original ? moveExercise(items, original, above(slots.filter((s) => s.key !== drag.key).map((s) => [s.key]), y)) : items;
        }
        const id = drag.key.slice("open-".length);
        return moveCircuit(items, id, above(groupsOf(slots).filter((g) => g[0] !== drag.key), y));
      });
    };
    const end = () => {
      const drag = dragged.current;
      dragged.current = null;
      setDragKey(null);
      if (!drag) return;
      const next = cleanCircuits(latest.current);
      setItems(() => next);
      // Dragging one of two out leaves a normal exercise behind.
      if (next.filter((i) => i.circuit).length < latest.current.filter((i) => i.circuit).length) {
        toast("One exercise left, so it's a normal exercise now", { undo: () => setItems(() => drag.before) });
      }
    };
    const block = (e: TouchEvent) => e.preventDefault();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("touchmove", block, { passive: false });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("touchmove", block);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragKey]);
  /** The same moves for the keyboard and VoiceOver's arrow keys on a handle. */
  const onHandleKey = (key: string) => (e: React.KeyboardEvent) => {
    const delta = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    if (!delta) return;
    e.preventDefault();
    setItems((items) => {
      const slots = slotsOf(items);
      if (key.startsWith("open-")) return moveCircuit(items, key.slice("open-".length), Math.max(0, groupsOf(slots).findIndex((g) => g[0] === key) + delta));
      const item = items.find((i) => i.key === key);
      return item ? cleanCircuits(moveExercise(items, item, Math.max(0, slots.findIndex((s) => s.key === key) + delta))) : items;
    });
  };

  const slots = slotsOf(state.items);
  const openItems = settings ? state.items.filter((i) => i.circuit?.id === settings.id) : [];
  const open = openItems[0]?.circuit ?? null;
  const between = restBetweenOf(openItems);
  const doseItem = state.items.find((i) => i.key === doseKey) ?? null;

  return (
    <div ref={scrollRef} data-scroll-root className="fixed inset-0 overflow-y-auto overscroll-none" style={{ background: "#F5F2EC", color: INK, fontFamily: FONT }}>
      <div className="sticky top-0 z-10 bg-white px-4 pb-3 pt-new-top">
        <header className="grid h-11 grid-cols-[1fr_auto_1fr] items-center">
          <button type="button" onClick={cancel} className="justify-self-start text-[17px] font-medium" style={{ color: MUTED }}>Cancel</button>
          <h1 className="text-[17px] font-extrabold">{isEdit ? "Edit workout" : "New workout"}</h1>
          <button type="button" onClick={() => void save()} disabled={!ok || saving} className="justify-self-end text-[17px] font-bold disabled:cursor-default" style={{ color: ok ? PURPLE : "#A8A29E" }}>
            {saving ? "Saving…" : "Save"}
          </button>
        </header>
      </div>

      <div className="px-4 pt-4" style={{ paddingBottom: "calc(max(40px, calc(env(safe-area-inset-bottom) + 24px)) + var(--workout-bar-pad, 0px))" }}>
        <div className="rounded-[18px] bg-white p-4">
          <label htmlFor="wk-name" className="text-[14px] font-bold">Name</label>
          <input
            id="wk-name"
            value={state.name}
            maxLength={60}
            onChange={(e) => setState((s) => ({ ...s, name: e.target.value }))}
            placeholder="Back day"
            className="mt-2 h-12 w-full rounded-[12px] border bg-white px-3.5 text-[16px] outline-none focus:border-[#7C3AED]"
            style={{ borderColor: BORDER, color: INK }}
          />
          <p className="mt-4 text-[14px] font-bold">Equipment</p>
          <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Equipment">
            {EQUIPMENT_OPTIONS.map((o) => {
              const on = equipment === o.key;
              return (
                <button
                  key={o.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => { setEquipTouched(true); setState((s) => ({ ...s, equipment: o.key })); }}
                  className="h-10 rounded-full border px-4 text-[15px] font-semibold"
                  style={on ? { background: PURPLE, borderColor: PURPLE, color: "#FFFFFF" } : { background: "#FFFFFF", borderColor: BORDER, color: INK }}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>

        <p className="mb-2 mt-5 px-1 text-[12px] font-extrabold uppercase tracking-[0.6px]" style={{ color: MUTED }}>
          Exercises · {minutes} min
        </p>
        {/* One flat list, also inside circuits: a row that is dragged into another card keeps its element. */}
        <div>
          {slots.map((slot, n) => {
            const before = slots[n - 1];
            const after = slots[n + 1];
            if (slot.type === "open") {
              const count = state.items.filter((i) => i.circuit?.id === slot.circuit.id).length;
              return (
                <div key={slot.key} ref={setRow(slot.key)} data-builder-circuit={slot.circuit.id} className={`flex min-h-[66px] items-center gap-2 rounded-t-[22px] border-[1.5px] border-b border-[#DDD0FE] border-b-[#EDE4FF] bg-[#F5F0FF] py-2.5 pl-3 pr-2 ${before ? "mt-3" : ""}`}>
                  <Handle label={`Move ${circuitName(count).toLowerCase()}`} onPointerDown={onHandleDown(slot.key)} onKeyDown={onHandleKey(slot.key)} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-extrabold leading-[1.2]">{circuitName(count)}</span>
                    <span className="mt-0.5 block text-[13px] leading-[1.3]" style={{ color: "#57534E" }}>{slot.circuit.restAfterRound ? `${slot.circuit.restAfterRound} sec rest after each` : "No rest after each"}</span>
                  </span>
                  <button type="button" onClick={() => setSettings({ id: slot.circuit.id, more: false })} className="relative h-9 shrink-0 whitespace-nowrap rounded-full bg-white px-3 text-[15px] font-bold after:absolute after:-inset-1 after:content-['']" style={{ color: PURPLE_INK }} aria-label={`${roundsText(slot.circuit.rounds)}. Circuit settings`}>{roundsText(slot.circuit.rounds)}</button>
                  <button type="button" onClick={() => setSettings({ id: slot.circuit.id, more: true })} className="flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: "#57534E" }} aria-label="More circuit options"><MoreHorizontal size={22} /></button>
                </div>
              );
            }
            if (slot.type === "close") {
              return (
                <div key={slot.key} ref={setRow(slot.key)} className={`rounded-b-[22px] border-[1.5px] border-t border-[#DDD0FE] border-t-[#F0EDE9] bg-white ${after ? "mb-3" : ""}`}>
                  <button type="button" onClick={() => setPicking({ to: "member", id: slot.circuit.id })} className="flex h-[46px] w-full items-center justify-center text-[15px] font-bold" style={{ color: PURPLE }}>+ Add to circuit</button>
                </div>
              );
            }
            const it = slot.item;
            const ex = map.get(it.exerciseId);
            const name = nameOf(it.exerciseId) ?? "Exercise";
            const editingTip = tipKey === it.key;
            const inside = !!it.circuit;
            const first = before?.type !== "item";
            const last = after?.type !== "item";
            return (
              <div
                key={slot.key}
                ref={setRow(slot.key)}
                data-builder-row
                className={`px-3 py-2.5 ${inside ? "border-x-[1.5px] border-x-[#DDD0FE]" : `${first ? "rounded-t-[18px]" : ""} ${last ? "rounded-b-[18px]" : ""}`}`}
                style={{ borderTop: first ? undefined : `1px solid ${HAIR}`, background: dragKey === it.key ? "#FAF8F5" : "#FFFFFF" }}
              >
                <div className="flex items-center gap-2.5">
                  <Handle label={`Move ${name}`} onPointerDown={onHandleDown(it.key)} onKeyDown={onHandleKey(it.key)} />
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[12px] max-[359px]:hidden" style={{ background: ex?.imageBg ?? "#E8F1FB" }} aria-hidden>
                    {ex?.imageStart && <img src={ex.imageStart} alt="" loading="lazy" className="h-full w-full object-contain" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-3 text-[16px] font-bold leading-[1.25] [hyphens:none] [overflow-wrap:normal]">{name}</span>
                    {!inside && isEachSide(it.reps) && <span className="block text-[12px] leading-[1.3]" style={{ color: MUTED }}>each side</span>}
                  </span>
                  <button type="button" onClick={() => setDoseKey(it.key)} className="relative h-9 shrink-0 whitespace-nowrap rounded-full px-3 text-[15px] font-bold after:absolute after:-inset-1 after:content-['']" style={{ background: WARM, color: INK }} aria-label={inside ? `Each round of ${name}: ${pillText(it)}` : `Sets and reps for ${name}: ${pillText(it)}${isEachSide(it.reps) ? " each side" : ""}`}>
                    {pillText(it)}
                  </button>
                  <button type="button" onClick={() => remove(it)} aria-label={`Remove ${name}`} className="-mr-2 -ml-1 flex h-11 w-10 shrink-0 items-center justify-center" style={{ color: "#A8A29E" }}>
                    <Trash2 size={19} />
                  </button>
                </div>
                {(editingTip || it.tip.trim()) && (
                  <div className="mt-2 pl-[88px] max-[359px]:pl-7">
                    {editingTip ? (
                      <TipEditor value={it.tip} onChange={(v) => patch(it.key, { tip: v })} onDone={() => setTipKey(null)} />
                    ) : (
                      <button type="button" onClick={() => setTipKey(it.key)} className="w-full rounded-[12px] px-3 py-2 text-left text-[13px] leading-[1.35]" style={{ background: WARM, color: "#44403C" }}>
                        {it.tip}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className={`${state.items.length ? "mt-3" : ""} grid grid-cols-2 gap-2`}>
          <button type="button" onClick={() => setPicking({ to: "end" })} className="flex h-[52px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-[15px] font-bold" style={{ background: LAVENDER, color: PURPLE_INK }}>
            <Plus size={19} strokeWidth={2.5} aria-hidden /> Add exercise
          </button>
          <button type="button" onClick={() => setPicking({ to: "circuit" })} className="flex h-[52px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-[15px] font-bold" style={{ background: LAVENDER, color: PURPLE_INK }}>
            <Repeat size={18} strokeWidth={2.25} aria-hidden /> Add circuit
          </button>
        </div>
        {err && <p className="mt-3 text-center text-[13px]" style={{ color: "#B91C1C" }}>{err}</p>}
      </div>

      <NewSheet open={!!doseItem} onOpenChange={(o) => { if (!o) setDoseKey(null); }} title={doseItem ? (nameOf(doseItem.exerciseId) ?? "Sets and reps") : "Sets and reps"}>
        {doseItem && (
          <DoseEditor
            item={doseItem}
            onChange={(p) => patch(doseItem.key, p)}
            onKind={(kind) => setItems((items) => items.map((i) => (i.key === doseItem.key ? withDoseKind(i, kind) : i)))}
            onTip={() => { setDoseKey(null); setTipKey(doseItem.key); }}
            onDone={() => setDoseKey(null)}
          />
        )}
      </NewSheet>

      <NewSheet open={!!open} onOpenChange={(o) => { if (!o) setSettings(null); }} title={circuitName(openItems.length)} subtitle="Do every exercise in a row. That's one round.">
        {open && settings && (
          <div>
            <Stepper label="Rounds" value={String(open.rounds)} onMinus={() => setItems((i) => setCircuit(i, open.id, { rounds: open.rounds - 1 }))} onPlus={() => setItems((i) => setCircuit(i, open.id, { rounds: open.rounds + 1 }))} minusDisabled={open.rounds <= MIN_ROUNDS} plusDisabled={open.rounds >= MAX_ROUNDS} />
            <div className="h-px" style={{ background: HAIR }} />
            <Stepper small label="Rest between exercises" value={restText(between)} onMinus={() => setItems((i) => setCircuit(i, open.id, { restBetween: stepRest(between, -1) }))} onPlus={() => setItems((i) => setCircuit(i, open.id, { restBetween: stepRest(between, 1) }))} minusDisabled={between <= 0} plusDisabled={between >= LONGEST_REST} />
            <div className="h-px" style={{ background: HAIR }} />
            <Stepper small label="Rest after each round" value={restText(open.restAfterRound)} onMinus={() => setItems((i) => setCircuit(i, open.id, { restAfterRound: stepRest(open.restAfterRound, -1) }))} onPlus={() => setItems((i) => setCircuit(i, open.id, { restAfterRound: stepRest(open.restAfterRound, 1) }))} minusDisabled={open.restAfterRound <= 0} plusDisabled={open.restAfterRound >= LONGEST_REST} />
            <NewSheetButton onClick={() => setSettings(null)}>Done</NewSheetButton>
            {settings.more && (
              <div className="mt-2">
                <NewSheetRow simple leading={<Rows3 />} title="Turn into normal exercises" onClick={() => changeCircuit("Turned into normal exercises", (i) => ungroupCircuit(i, open.id))} />
                <NewSheetRow simple destructive leading={<Trash2 className="text-[var(--new-destructive)]" />} title="Remove circuit" onClick={() => changeCircuit("Removed the circuit", (i) => removeCircuit(i, open.id))} />
              </div>
            )}
          </div>
        )}
      </NewSheet>

      <NewConfirm
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="Discard this workout?"
        subtitle="Your changes won't be saved."
        action="Discard"
        cancelLabel="Keep editing"
        busy={false}
        error={null}
        onConfirm={() => { setDiscardOpen(false); leave(); }}
      />

      <ExercisePicker open={!!picking} hint={picking?.to === "circuit" ? "Done in this order, back to back. Pick at least 2." : picking?.to === "member" ? "Added to the end of the circuit. Drag to reorder." : "Added to the end. Drag to reorder."} onClose={() => setPicking(null)} onDone={addPicked} />
    </div>
  );
}

function TipEditor({ value, onChange, onDone }: { value: string; onChange: (v: string) => void; onDone: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="rounded-[12px] border px-3 pb-1.5 pt-2" style={{ background: WARM, borderColor: PURPLE }}>
      <textarea
        ref={ref}
        value={value}
        rows={2}
        maxLength={TIP_MAX}
        onChange={(e) => onChange(cleanTip(e.target.value))}
        onBlur={() => { onChange(value.trim()); onDone(); }}
        placeholder="A short tip for this exercise"
        aria-label="Tip"
        className="block w-full resize-none bg-transparent text-[13px] leading-[1.35] outline-none"
        style={{ color: INK }}
      />
      <p className="text-right text-[11px] font-semibold" style={{ color: value.length >= TIP_MAX ? "#C2410C" : "#A8A29E" }}>{value.length}/{TIP_MAX}</p>
    </div>
  );
}

function DoseEditor({ item, onChange, onKind, onTip, onDone }: { item: BuilderItem; onChange: (p: Partial<BuilderItem>) => void; onKind: (kind: "reps" | "time") => void; onTip: () => void; onDone: () => void }) {
  const each = isEachSide(item.reps);
  const seconds = itemSeconds(item);
  const kind = seconds === null ? "reps" : "time";
  return (
    <div>
      {!item.circuit && (
        <>
          <Stepper label="Sets" value={String(item.sets)} onMinus={() => onChange({ sets: clampSets(item.sets - 1) })} onPlus={() => onChange({ sets: clampSets(item.sets + 1) })} minusDisabled={item.sets <= MIN_SETS} plusDisabled={item.sets >= MAX_SETS} />
          <div className="h-px" style={{ background: HAIR }} />
        </>
      )}
      <div className="mt-3 grid grid-cols-2 rounded-full p-1" style={{ background: WARM }} role="radiogroup" aria-label="Reps or time">
        {(["reps", "time"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { if (kind !== k) onKind(k); }} className="relative h-10 rounded-full text-[15px] font-bold after:absolute after:-inset-1 after:content-['']" style={kind === k ? { background: "#FFFFFF", color: INK, boxShadow: "0 1px 3px rgba(20,18,24,.12)" } : { color: MUTED }}>
            {k === "reps" ? "Reps" : "Time"}
          </button>
        ))}
      </div>
      {seconds === null ? (
        <div className="flex items-center gap-3 py-3">
          <span className="flex-1 text-[16px] font-bold">Reps</span>
          <StepButton label="Fewer reps" onClick={() => onChange({ reps: stepReps(item.reps, -1) })}><Minus size={18} /></StepButton>
          <input
            value={item.reps}
            onChange={(e) => onChange({ reps: e.target.value.slice(0, 20) })}
            onBlur={() => onChange({ reps: cleanReps(item.reps) })}
            placeholder="8"
            aria-label="Reps"
            className="h-11 w-[92px] rounded-[12px] border text-center text-[17px] font-bold outline-none"
            style={{ borderColor: BORDER, color: INK }}
          />
          <StepButton label="More reps" onClick={() => onChange({ reps: stepReps(item.reps, 1) })}><Plus size={18} /></StepButton>
        </div>
      ) : (
        <Stepper small label="Time" value={fmtDurationShort(seconds)} minusLabel="Less time" plusLabel="More time" onMinus={() => onChange(timeDose(stepTime(seconds, -1), each))} onPlus={() => onChange(timeDose(stepTime(seconds, 1), each))} minusDisabled={seconds <= 5} />
      )}
      <div className="flex flex-wrap gap-2">
        <NewSheetChip selected={each} onClick={() => onChange(seconds === null ? { reps: toggleEach(item.reps) } : timeDose(seconds, !each))}>Each side</NewSheetChip>
        {!item.tip.trim() && <NewSheetChip selected={false} onClick={onTip}>+ Add a tip</NewSheetChip>}
      </div>
      {seconds === null && <p className="mt-2 text-[13px]" style={{ color: MUTED }}>Type a range like 8-12, or 10 each.</p>}
      <NewSheetButton onClick={onDone}>Done</NewSheetButton>
    </div>
  );
}

function Stepper({ label, value, small, minusLabel, plusLabel, onMinus, onPlus, minusDisabled, plusDisabled }: { label: string; value: string; /** Values with a word in them ("60 sec"). */ small?: boolean; minusLabel?: string; plusLabel?: string; onMinus: () => void; onPlus: () => void; minusDisabled?: boolean; plusDisabled?: boolean }) {
  return (
    <div className="flex items-center gap-2 py-3">
      <span className="min-w-0 flex-1 text-[16px] font-bold leading-[1.25]">{label}</span>
      <StepButton label={minusLabel ?? (small ? `Less ${label.toLowerCase()}` : `Fewer ${label.toLowerCase()}`)} onClick={onMinus} disabled={minusDisabled}><Minus size={18} /></StepButton>
      <span className={`w-[66px] text-center font-extrabold tabular-nums ${small ? "whitespace-nowrap text-[16px]" : "text-[22px]"}`} aria-live="polite">{value}</span>
      <StepButton label={plusLabel ?? `More ${label.toLowerCase()}`} onClick={onPlus} disabled={plusDisabled}><Plus size={18} /></StepButton>
    </div>
  );
}

const LONGEST_REST = Math.max(...REST_STEPS);

/** The rows of each top-level block together: a circuit's header, exercises and footer count as one when a whole circuit moves. */
function groupsOf(slots: readonly Slot<BuilderItem>[]): string[][] {
  const out: string[][] = [];
  let inside = false;
  for (const s of slots) {
    if (inside) out[out.length - 1]?.push(s.key);
    else out.push([s.key]);
    if (s.type !== "item") inside = s.type === "open";
  }
  return out;
}

function Handle({ label, onPointerDown, onKeyDown }: { label: string; onPointerDown: (e: React.PointerEvent) => void; onKeyDown: (e: React.KeyboardEvent) => void }) {
  return (
    <button type="button" aria-label={label} onPointerDown={onPointerDown} onKeyDown={onKeyDown} className="relative -ml-1 flex h-11 w-6 shrink-0 cursor-grab touch-none items-center justify-center after:absolute after:inset-y-0 after:-inset-x-2.5 after:content-['']" style={{ color: "#A8A29E" }}>
      <DragDots />
    </button>
  );
}

function StepButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40" style={{ background: WARM, color: INK }}>
      {children}
    </button>
  );
}

function DragDots() {
  return (
    <svg width="12" height="18" viewBox="0 0 12 18" fill="currentColor" aria-hidden>
      {[3, 9, 15].map((y) => [3, 9].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
    </svg>
  );
}
