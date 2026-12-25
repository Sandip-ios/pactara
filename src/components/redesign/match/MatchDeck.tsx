import "./match.css";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Heart, RotateCcw, Settings, X } from "lucide-react";
import { NewSheetButton, NewSheetChip } from "../NewSheet";
import { newToast as toast } from "../new-toast";
import { MatchGrid } from "./MatchGrid";
import { RoundButton, useRecordMatch } from "./MatchBits";
import { MATCH_SETUP_KEY, localDay, useMatchHistory } from "./useMatchData";
import { useStartWorkout } from "@/components/workout/useStartWorkout";
import { getActiveWorkout, updateActiveWorkout } from "@/lib/active-workout";
import { MY_WORKOUTS_KEY, useExerciseMap, type LibraryExercise } from "@/lib/exercise-library";
import { saveBuiltWorkout } from "@/lib/lifts.functions";
import { saveMatchSetup } from "@/lib/match.functions";
import { atEnd, matchesOf, replaySkipped, skippedOf, swipe, undo, type DeckState } from "@/lib/match-deck-state";
import { equipmentFromExercises } from "@/lib/new-workout-builder";
import { trackMatch } from "@/lib/workout-analytics";
import {
  EQUIPMENT_CHOICES,
  buildMatches,
  compoundFirst,
  coverageLine,
  doseLabel,
  equipmentLabel,
  focusTitle,
  levelLabel,
  partsText,
  repeatPill,
  type MatchEquipment,
  type MatchSetup,
  type MatchWorkout,
} from "@/lib/workout-match";

const INK = "#1C1917";
const MUTED = "#78716C";
const PURPLE = "#7C3AED";
const PURPLE_INK = "#6D28D9";
const GREEN = "#15803D";
const HAIR = "#F0EDE9";
const FONT = "Inter, system-ui, sans-serif";
const THRESHOLD = 110;

type SaveState = Record<string, string>;
const savedKey = (userId: string) => `match-saved:${userId}`;
function readSaved(userId: string): SaveState {
  try {
    return JSON.parse(localStorage.getItem(savedKey(userId)) ?? "{}") as SaveState;
  } catch {
    return {};
  }
}
function writeSaved(userId: string, s: SaveState) {
  try {
    localStorage.setItem(savedKey(userId), JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

/** Saves a matched workout to My workouts once per signature, then starts or reports it. */
export function useMatchActions(userId: string, deck: Pick<DeckState, "day" | "focus">) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const saveFn = useServerFn(saveBuiltWorkout);
  const start = useStartWorkout();
  const record = useRecordMatch();
  const { map } = useExerciseMap();
  const [busy, setBusy] = useState(false);
  const exercisesOf = (w: MatchWorkout) => [
    ...w.warmup.map((m) => ({ exerciseId: m.exerciseId, sets: m.dose.sets, restSeconds: m.dose.restSeconds, tip: "Warm-up", ...(m.dose.seconds ? { seconds: m.dose.seconds } : { reps: m.dose.reps }) })),
    ...compoundFirst(w.moves).map((m) => ({ exerciseId: m.exerciseId, sets: m.dose.sets, restSeconds: m.dose.restSeconds, ...(m.dose.seconds ? { seconds: m.dose.seconds } : { reps: m.dose.reps }) })),
  ];
  const ensureSaved = async (w: MatchWorkout): Promise<string> => {
    const saved = readSaved(userId);
    const existing = saved[w.signature];
    if (existing) return existing;
    const exercises = exercisesOf(w);
    const equipment = equipmentFromExercises(exercises.map((e) => map.get(e.exerciseId)?.equipment ?? "bodyweight"));
    const res = await saveFn({ data: { name: w.name, exercises, equipment, matchMinutes: w.minutes } });
    writeSaved(userId, { ...saved, [w.signature]: res.workout.id });
    void qc.invalidateQueries({ queryKey: MY_WORKOUTS_KEY });
    return res.workout.id;
  };
  const run = async (w: MatchWorkout, kind: "start" | "save", splitPart: string | null = null) => {
    if (busy) return;
    if (kind === "start" && getActiveWorkout()) {
      void navigate({ to: "/workout/log" });
      return;
    }
    setBusy(true);
    try {
      const id = await ensureSaved(w);
      record({ day: deck.day, focus: deck.focus, signatures: [w.signature], action: kind, workoutId: id });
      if (kind === "start") {
        trackMatch("match_start_now", { signature: w.signature });
        await start.startSaved({ id, name: w.name, exercises: exercisesOf(w) });
        // The split's own workout for the day: finishing it moves the split on, on a rest day too.
        if (splitPart) updateActiveWorkout((x) => ({ ...x, splitPart }));
      } else {
        trackMatch("match_saved", { signature: w.signature });
        toast("Saved to your workouts", { success: true, action: { label: "View", onClick: () => void navigate({ to: "/workouts/$workoutId", params: { workoutId: id } }) } });
      }
    } catch (e) {
      console.error("[match] save failed", e);
      toast("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return { busy, start: (w: MatchWorkout, opts?: { splitPart?: string | null }) => void run(w, "start", opts?.splitPart ?? null), save: (w: MatchWorkout) => void run(w, "save") };
}

export function MatchDeck({ deck, setup, userId, onChange, onClose, onSettings, onAnotherFocus }: {
  deck: DeckState;
  setup: MatchSetup;
  userId: string;
  onChange: (d: DeckState) => void;
  onClose: () => void;
  onSettings: () => void;
  onAnotherFocus: () => void;
}) {
  const qc = useQueryClient();
  const { data: lib, map } = useExerciseMap();
  const { data: history } = useMatchHistory();
  const saveSetupFn = useServerFn(saveMatchSetup);
  const record = useRecordMatch();
  const actions = useMatchActions(userId, deck);
  const [matched, setMatched] = useState<MatchWorkout | null>(null);
  const [review, setReview] = useState(false);
  const nextCard = useRef<HTMLDivElement>(null);
  const today = deck.day;
  const topWorkout = deck.workouts[deck.pos];
  const top = topWorkout ? { ...topWorkout, moves: compoundFirst(topWorkout.moves) } : null;
  const nextWorkout = deck.workouts[deck.pos + 1];
  const ended = atEnd(deck);
  const title = focusTitle(deck.focus);

  const shownOnce = useRef(false);
  useEffect(() => {
    if (shownOnce.current) return;
    shownOnce.current = true;
    trackMatch("match_deck_shown", { focus: deck.focus, minutes: deck.minutes, count: deck.workouts.length, resumed: deck.pos > 0 });
    if (deck.pos === 0 && deck.workouts.length) record({ day: today, focus: deck.focus, signatures: deck.workouts.map((w) => w.signature), action: "shown" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const endTracked = useRef(false);
  useEffect(() => {
    if (!ended || endTracked.current) return;
    endTracked.current = true;
    trackMatch("match_deck_end", { matches: matchesOf(deck).length, total: deck.workouts.length });
    if (deck.reason) trackMatch("match_not_enough_shown", { count: deck.workouts.length });
  }, [ended, deck]);

  const decide = (action: "match" | "skip") => {
    if (!top) return;
    trackMatch("match_swipe", { direction: action, signature: top.signature, position: deck.pos + 1 });
    record({ day: today, focus: deck.focus, signatures: [top.signature], action });
    onChange(swipe(deck, action));
    if (action === "match") setMatched(top);
  };
  const doUndo = () => {
    if (!deck.decisions.length) return;
    trackMatch("match_undo", { position: deck.pos });
    setReview(false);
    onChange(undo(deck));
  };
  const rebuild = (s: MatchSetup, more: boolean) => {
    if (!lib?.length) return;
    const res = buildMatches({ focus: deck.focus, equipment: s.equipment, level: s.level, goal: s.goal, minutes: deck.minutes, library: lib, history: history ?? [], today: localDay(), ...(more ? { variant: deck.workouts.length + 1, exclude: deck.workouts.map((w) => w.signature) } : {}) });
    if (more) {
      const fresh = res.workouts.filter((w) => !deck.workouts.some((d) => d.signature === w.signature));
      if (!fresh.length) {
        toast("No more matches for this setup");
        return;
      }
      onChange({ ...deck, workouts: [...deck.workouts, ...fresh], reason: res.reason });
      record({ day: today, focus: deck.focus, signatures: fresh.map((w) => w.signature), action: "shown" });
    } else {
      onChange({ ...deck, workouts: res.workouts, reason: res.reason, pos: 0, decisions: [] });
      record({ day: today, focus: deck.focus, signatures: res.workouts.map((w) => w.signature), action: "shown" });
    }
    endTracked.current = false;
    setReview(false);
  };
  const addEquipment = (e: MatchEquipment) => {
    const next: MatchSetup = { ...setup, equipment: [...setup.equipment.filter((x) => x !== "bodyweight"), e] };
    qc.setQueryData(MATCH_SETUP_KEY, next);
    void saveSetupFn({ data: next }).catch(() => {});
    trackMatch("match_equipment_added", { equipment: e });
    rebuild(next, false);
  };

  const matches = matchesOf(deck);
  return (
    <div className="fixed inset-0 flex flex-col" style={{ background: "#F5F2EC", color: INK, fontFamily: FONT }}>
      <header className="flex shrink-0 items-center justify-between px-4 pt-new-top">
        <RoundButton label="Close" onClick={onClose}><X size={22} /></RoundButton>
        <div className="min-w-0 text-center">
          <div className="truncate text-[17px] font-extrabold">{title}</div>
          {!ended && deck.workouts.length > 0 && <div className="text-[13px]" style={{ color: MUTED }}>{deck.pos + 1} of {deck.workouts.length}</div>}
        </div>
        <RoundButton label="Edit your setup" onClick={onSettings}><Settings size={20} /></RoundButton>
      </header>
      <div className="relative min-h-0 flex-1" style={{ margin: "10px 12px", marginBottom: "calc(22px + env(safe-area-inset-bottom) + var(--workout-bar-pad, 0px))" }}>
        {!ended && top ? (
          <>
            {nextWorkout && <div key={nextWorkout.signature} ref={nextCard} className="pointer-events-none absolute inset-0" style={{ transform: "translateY(8px) scale(.96)" }} aria-hidden inert>
              <SwipeCard w={{ ...nextWorkout, moves: compoundFirst(nextWorkout.moves) }} map={map} setup={setup} today={today} onDecide={() => {}} onUndo={() => {}} canUndo={false} preview />
            </div>}
            <SwipeCard key={top.signature} w={top} map={map} setup={setup} today={today} onDecide={decide} onUndo={doUndo} canUndo={deck.decisions.length > 0} underCard={nextCard} />
          </>
        ) : deck.reason && !review ? (
          <NotEnoughCard deck={deck} setup={setup} matches={matches.length} onAdd={addEquipment} onMore={() => rebuild(setup, true)} onReview={() => setReview(true)} onUndo={doUndo} />
        ) : (
          <EndOfDeck deck={deck} map={map} matches={matches} skipped={skippedOf(deck).length} busy={actions.busy} onStart={actions.start} onAnotherFocus={onAnotherFocus} onReplay={() => { setReview(false); endTracked.current = false; onChange(replaySkipped(deck)); }} />
        )}
      </div>
      {matched && <MatchScreen w={matched} map={map} busy={actions.busy} onStart={() => actions.start(matched)} onSave={() => { actions.save(matched); setMatched(null); }} onKeep={() => setMatched(null)} />}
    </div>
  );
}

function SwipeCard({ w, map, setup, today, onDecide, onUndo, canUndo, underCard, preview = false }: {
  w: MatchWorkout;
  map: ReadonlyMap<string, LibraryExercise>;
  setup: MatchSetup;
  today: string;
  onDecide: (a: "match" | "skip") => void;
  onUndo: () => void;
  canUndo: boolean;
  underCard?: React.RefObject<HTMLDivElement | null>;
  preview?: boolean;
}) {
  const card = useRef<HTMLElement>(null);
  const tint = useRef<HTMLDivElement>(null);
  const matchStamp = useRef<HTMLSpanElement>(null);
  const skipStamp = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ x: number; y: number; on: boolean; samples: { x: number; t: number }[] } | null>(null);
  const xNow = useRef(0);
  const frame = useRef<number | null>(null);
  const timer = useRef<number | null>(null);
  const animating = useRef(false);
  const reduced = useRef(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      reduced.current = media.matches;
      if (matchStamp.current) matchStamp.current.style.transform = media.matches ? "none" : "rotate(-14deg)";
      if (skipStamp.current) skipStamp.current.style.transform = media.matches ? "none" : "rotate(14deg)";
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  const paint = (x: number) => {
    xNow.current = x;
    const progress = Math.min(1, Math.abs(x) / THRESHOLD);
    if (card.current) card.current.style.transform = `translate3d(${x}px,0,0) rotate(${reduced.current ? 0 : x / 22}deg)`;
    if (tint.current) tint.current.style.background = x > 0 ? `rgba(22,163,74,${0.22 * progress})` : x < 0 ? `rgba(220,38,38,${0.22 * progress})` : "transparent";
    if (matchStamp.current) matchStamp.current.style.opacity = x > 0 ? String(progress) : "0";
    if (skipStamp.current) skipStamp.current.style.opacity = x < 0 ? String(progress) : "0";
    if (underCard?.current) underCard.current.style.transform = `translateY(${8 * (1 - progress)}px) scale(${0.96 + 0.04 * progress})`;
  };
  const schedulePaint = (x: number) => {
    xNow.current = x;
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      paint(xNow.current);
    });
  };
  const transitions = (ms: number) => {
    const ease = reduced.current ? "linear" : "cubic-bezier(.2,.8,.2,1)";
    if (card.current) card.current.style.transition = `transform ${ms}ms ${ease}, opacity ${reduced.current ? 90 : ms}ms ${ease}`;
    if (underCard?.current) underCard.current.style.transition = `transform ${ms}ms ${ease}`;
    for (const stamp of [matchStamp.current, skipStamp.current]) if (stamp) stamp.style.transition = `opacity ${Math.min(120, ms)}ms linear`;
    if (tint.current) tint.current.style.transition = `background ${Math.min(120, ms)}ms linear`;
  };
  const stopTransitions = () => {
    if (card.current) card.current.style.transition = "none";
    if (underCard?.current) underCard.current.style.transition = "none";
    for (const stamp of [matchStamp.current, skipStamp.current]) if (stamp) stamp.style.transition = "none";
    if (tint.current) tint.current.style.transition = "none";
  };
  const snapBack = () => {
    const el = card.current;
    if (!el || animating.current) return;
    drag.current = null;
    animating.current = true;
    if (frame.current !== null) { cancelAnimationFrame(frame.current); frame.current = null; }
    paint(xNow.current); // land on the latest drag position first
    const ms = reduced.current ? 100 : 260;
    transitions(ms);
    void el.offsetWidth; // commit the transition before the new transform so it animates
    el.style.opacity = "1";
    paint(0);
    timer.current = window.setTimeout(() => { animating.current = false; }, ms);
  };
  const flyOut = (direction: "match" | "skip", velocity = 0) => {
    const el = card.current;
    if (!el || animating.current) return;
    drag.current = null;
    animating.current = true;
    if (frame.current !== null) { cancelAnimationFrame(frame.current); frame.current = null; }
    paint(xNow.current);
    const sign = direction === "match" ? 1 : -1;
    // The final displacement is at least viewport + card width, even on a reversed flick.
    const target = sign * (window.innerWidth + el.offsetWidth + Math.max(24, Math.abs(xNow.current)));
    const distance = Math.abs(target - xNow.current);
    const ms = reduced.current ? 100 : Math.max(140, Math.min(260, distance / Math.max(Math.abs(velocity) * 2, 2.8)));
    transitions(ms);
    void el.offsetWidth; // commit the transition before the new transform so it animates
    el.style.opacity = reduced.current ? "0" : "1";
    paint(target);
    timer.current = window.setTimeout(() => onDecide(direction), ms);
  };
  // One gesture core shared by touch (iOS) and mouse/pen pointer input.
  const beginDrag = (x: number, y: number, target: EventTarget | null) => {
    if (preview || animating.current) return;
    if (target instanceof Element && target.closest("button")) return;
    drag.current = { x, y, on: false, samples: [] };
  };
  /** Returns true while the gesture is (or is becoming) a horizontal card drag. */
  const moveDrag = (cx: number, cy: number): boolean => {
    const d = drag.current;
    if (!d || animating.current) return false;
    const mx = cx - d.x;
    const my = cy - d.y;
    if (!d.on) {
      if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my)) {
        d.on = true;
        d.x = cx;
        d.y = cy;
        d.samples = [{ x: 0, t: performance.now() }];
        stopTransitions();
        schedulePaint(0);
        return true;
      }
      if (Math.abs(my) > 10) {
        drag.current = null;
        return false;
      }
      // Not decided yet: horizontal-leaning moves are still ours.
      return Math.abs(mx) > Math.abs(my);
    }
    const x = cx - d.x;
    const now = performance.now();
    d.samples.push({ x, t: now });
    d.samples = d.samples.filter((s) => now - s.t <= 80);
    schedulePaint(x);
    return true;
  };
  const endDrag = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    const now = performance.now();
    const recent = d.samples.filter((s) => now - s.t <= 80);
    const last = recent[recent.length - 1] ?? d.samples[d.samples.length - 1];
    const first = recent[0] ?? last;
    const velocity = last && first && last.t > first.t ? (last.x - first.x) / (last.t - first.t) : 0;
    const x = xNow.current;
    if (Math.abs(x) > THRESHOLD) flyOut(x > 0 ? "match" : "skip", velocity);
    else if (Math.abs(velocity) > 0.5) flyOut(velocity > 0 ? "match" : "skip", velocity);
    else snapBack();
  };
  const cancelDrag = () => {
    const d = drag.current;
    drag.current = null;
    // snapBack animates (260ms), never jumps.
    if (d?.on) snapBack();
  };
  const handlers = useRef({ beginDrag, moveDrag, endDrag, cancelDrag });
  handlers.current = { beginDrag, moveDrag, endDrag, cancelDrag };

  // iOS WKWebView: drive the drag from non-passive touch events so a locked
  // horizontal drag can preventDefault every move (no scroll, no back-swipe,
  // no pointercancel stealing the gesture).
  useEffect(() => {
    const el = card.current;
    if (!el || preview) return;
    let touchId: number | null = null;
    const find = (list: TouchList) => {
      for (let i = 0; i < list.length; i++) if (list[i]!.identifier === touchId) return list[i]!;
      return null;
    };
    const onStart = (e: TouchEvent) => {
      if (touchId !== null || e.touches.length !== 1) return;
      const t = e.changedTouches[0]!;
      touchId = t.identifier;
      handlers.current.beginDrag(t.clientX, t.clientY, e.target);
    };
    const onMove = (e: TouchEvent) => {
      const t = touchId === null ? null : find(e.changedTouches);
      if (!t) return;
      if (handlers.current.moveDrag(t.clientX, t.clientY) && e.cancelable) e.preventDefault();
    };
    const onEnd = (e: TouchEvent) => {
      if (touchId === null || !find(e.changedTouches)) return;
      touchId = null;
      handlers.current.endDrag();
    };
    const onCancel = (e: TouchEvent) => {
      if (touchId === null || !find(e.changedTouches)) return;
      touchId = null;
      handlers.current.cancelDrag();
    };
    const opts = { passive: false } as const;
    el.addEventListener("touchstart", onStart, opts);
    el.addEventListener("touchmove", onMove, opts);
    el.addEventListener("touchend", onEnd, opts);
    el.addEventListener("touchcancel", onCancel, opts);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onCancel);
    };
  }, [preview]);

  // Mouse and pen only; touch is handled above.
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType === "touch" || (e.pointerType === "mouse" && e.button !== 0)) return;
    beginDrag(e.clientX, e.clientY, e.target);
  };
  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    const wasOn = drag.current?.on;
    moveDrag(e.clientX, e.clientY);
    if (!wasOn && drag.current?.on) e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onUp = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    endDrag();
  };
  const onCancel = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    cancelDrag();
  };
  const chips = [`${w.minutes === 60 ? "60+" : w.minutes} min`, equipmentLabel(setup.equipment), levelLabel(setup.level)];
  return (
    <article
      ref={card}
      className="absolute inset-0 overflow-hidden rounded-[28px] bg-white"
      style={{ transform: "translate3d(0,0,0) rotate(0deg)", transition: "transform 260ms cubic-bezier(.2,.8,.2,1)", willChange: preview ? "auto" : "transform", boxShadow: "0 10px 30px rgba(20,18,24,.14)", touchAction: "pan-y" }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      aria-label={w.name}
    >
      <div className="h-full overflow-y-auto overscroll-contain pb-[120px]" style={{ touchAction: "pan-y" }}>
        <div className="relative p-2.5">
          <MatchGrid moves={w.moves} map={map} />
          <span className="absolute left-5 top-5 rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "rgba(255,255,255,.92)", color: w.lastDone ? INK : PURPLE_INK }}>{repeatPill(w.lastDone, today)}</span>
        </div>
        <div className="px-4 pt-2">
          <h2 className="m-0 text-[27px] font-black leading-[1.1] tracking-[-0.4px]">{w.name}</h2>
          <p className="mt-1.5 text-[15px] font-bold" style={{ color: GREEN }}>✓ {coverageLine(w.focus, w.coverage)}</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {chips.map((c, i) => (
              <span key={c} className="rounded-full px-2.5 py-1 text-[13px] font-bold" style={i === 0 ? { background: "#EDE9FE", color: PURPLE_INK } : { background: "#F5F2EC", color: "#44403C" }}>{c}</span>
            ))}
          </div>
          {w.warmup.length > 0 && (
            <>
              <SectionLabel left="Warm-up · 5 min" />
              <MoveList moves={w.warmup} map={map} numbered={false} />
            </>
          )}
          <SectionLabel left="The workout · Big moves first" right={`${w.totalSets} sets`} />
          <MoveList moves={w.moves} map={map} numbered />
        </div>
      </div>
      <div ref={tint} className="pointer-events-none absolute inset-0 rounded-[28px]" style={{ background: "transparent" }} aria-hidden />
      <span ref={matchStamp} className="pointer-events-none absolute left-6 top-16 rounded-[10px] border-[4px] px-3 py-1 text-[34px] font-black tracking-[2px]" style={{ opacity: 0, color: "#16A34A", borderColor: "#16A34A", transform: "rotate(-14deg)" }} aria-hidden>MATCH</span>
      <span ref={skipStamp} className="pointer-events-none absolute right-6 top-16 rounded-[10px] border-[4px] px-3 py-1 text-[34px] font-black tracking-[2px]" style={{ opacity: 0, color: "#DC2626", borderColor: "#DC2626", transform: "rotate(14deg)" }} aria-hidden>SKIP</span>
      {!preview && <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-5 pb-4 pt-10" style={{ background: "linear-gradient(to bottom, rgba(255,255,255,0), #FFFFFF 55%)" }}>
        <button type="button" aria-label="Undo" onClick={onUndo} disabled={!canUndo} className="flex h-11 w-11 items-center justify-center rounded-full bg-white disabled:opacity-40" style={{ boxShadow: "0 2px 8px rgba(20,18,24,.14)", color: "#D97706" }}><RotateCcw size={20} /></button>
        <button type="button" aria-label="Skip" onClick={() => flyOut("skip")} className="flex h-16 w-16 items-center justify-center rounded-full bg-white" style={{ boxShadow: "0 4px 12px rgba(20,18,24,.16)", color: "#DC2626" }}><X size={30} strokeWidth={3} /></button>
        <button type="button" aria-label="Match" onClick={() => flyOut("match")} className="flex h-16 w-16 items-center justify-center rounded-full" style={{ background: PURPLE, color: "#FFFFFF", boxShadow: "0 6px 16px rgba(124,58,237,.4)" }}><Heart size={28} fill="currentColor" /></button>
      </div>}
    </article>
  );
}

function SectionLabel({ left, right }: { left: string; right?: string }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between text-[12px] font-extrabold uppercase tracking-[0.6px]" style={{ color: MUTED }}>
      <span>{left}</span>
      {right && <span>{right}</span>}
    </div>
  );
}
function MoveList({ moves, map, numbered }: { moves: MatchWorkout["moves"]; map: ReadonlyMap<string, LibraryExercise>; numbered: boolean }) {
  return (
    <ol className="m-0 list-none p-0">
      {moves.map((m, i) => {
        const ex = map.get(m.exerciseId);
        return (
          <li key={`${m.exerciseId}-${i}`} className="flex items-center gap-3 py-2" style={{ borderTop: i ? `1px solid ${HAIR}` : undefined }}>
            <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[12px]" style={{ background: ex?.imageBg ?? "#D8F1FD" }}>
              {ex?.imageStart && <img src={ex.imageStart} alt="" loading="lazy" className="h-full w-full object-cover" />}
              {numbered && <span className="absolute left-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-extrabold text-white" style={{ background: INK }}>{i + 1}</span>}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-[1.25]">{m.name}</span>
              {m.parts.length > 0 && <span className="mt-0.5 block truncate text-[12px]" style={{ color: MUTED }}>{partsText(m.parts)}</span>}
            </span>
            <span className="shrink-0 rounded-full px-2.5 py-1 text-[13px] font-extrabold" style={{ background: "#EDE9FE", color: PURPLE_INK }}>{doseLabel(m.dose)}</span>
          </li>
        );
      })}
    </ol>
  );
}

function MatchScreen({ w, map, busy, onStart, onSave, onKeep }: { w: MatchWorkout; map: ReadonlyMap<string, LibraryExercise>; busy: boolean; onStart: () => void; onSave: () => void; onKeep: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center overflow-y-auto px-6 pt-new-top text-white" style={{ background: "radial-gradient(circle at 50% 30%, #A78BFA 0%, #7C3AED 45%, #4C1D95 100%)", fontFamily: FONT, paddingBottom: "max(20px, env(safe-area-inset-bottom))" }} role="dialog" aria-label="It's a match">
      <div className="mt-8 text-[15px] font-extrabold tracking-[3px]">IT'S A</div>
      <div className="text-[64px] font-black italic leading-none tracking-[-1px]">Match!</div>
      <div className="match-pop mt-8 w-full max-w-[300px] rounded-[22px] bg-white p-2.5" style={{ transform: "rotate(-3deg)", boxShadow: "0 16px 40px rgba(20,18,24,.35)", color: INK }}>
        <MatchGrid moves={w.moves} map={map} gap={3} radius={10} />
        <div className="px-1.5 pb-1.5 pt-2.5">
          <div className="text-[19px] font-extrabold leading-tight">{w.name}</div>
          <div className="mt-1 text-[13px] font-bold" style={{ color: GREEN }}>✓ {coverageLine(w.focus, w.coverage)}</div>
        </div>
      </div>
      <div className="mt-auto flex w-full max-w-[360px] flex-col gap-2.5 pt-8">
        <button type="button" onClick={onStart} disabled={busy} className="h-[52px] rounded-full bg-white text-[17px] font-bold disabled:opacity-70" style={{ color: PURPLE_INK }}>Start now</button>
        <button type="button" onClick={onSave} disabled={busy} className="h-[52px] rounded-full text-[17px] font-bold text-white disabled:opacity-70" style={{ background: "rgba(255,255,255,.2)" }}>Save to my workouts</button>
        <button type="button" onClick={onKeep} className="h-12 text-[16px] font-bold text-white/90">Keep swiping</button>
      </div>
    </div>
  );
}

function EndOfDeck({ deck, map, matches, skipped, busy, onStart, onAnotherFocus, onReplay }: {
  deck: DeckState;
  map: ReadonlyMap<string, LibraryExercise>;
  matches: MatchWorkout[];
  skipped: number;
  busy: boolean;
  onStart: (w: MatchWorkout) => void;
  onAnotherFocus: () => void;
  onReplay: () => void;
}) {
  return (
    <div className="absolute inset-0 overflow-y-auto rounded-[28px] bg-white px-5 pb-6 pt-8" style={{ boxShadow: "0 10px 30px rgba(20,18,24,.1)" }}>
      <h2 className="m-0 text-center text-[24px] font-extrabold">That's all for {focusTitle(deck.focus)}</h2>
      <p className="mt-1 text-center text-[15px]" style={{ color: MUTED }}>You matched with {matches.length} {matches.length === 1 ? "workout" : "workouts"}</p>
      {matches.length > 0 && (
        <>
          <SectionLabel left="Your matches today" />
          <ul className="m-0 list-none p-0">
            {matches.map((w, i) => {
              const ex = map.get(w.moves[0]?.exerciseId ?? "");
              return (
                <li key={w.signature} className="flex items-center gap-3 py-2.5" style={{ borderTop: i ? `1px solid ${HAIR}` : undefined }}>
                  <span className="h-12 w-12 shrink-0 overflow-hidden rounded-[12px]" style={{ background: ex?.imageBg ?? "#D8F1FD" }}>{ex?.imageStart && <img src={ex.imageStart} alt="" className="h-full w-full object-cover" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">{w.name}</span>
                    <span className="block text-[12px]" style={{ color: MUTED }}>{w.moves.length} exercises · {w.minutes === 60 ? "60+" : w.minutes} min</span>
                  </span>
                  <button type="button" disabled={busy} onClick={() => onStart(w)} className="h-9 shrink-0 rounded-full px-4 text-[14px] font-bold text-white disabled:opacity-60" style={{ background: PURPLE }}>Start</button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <NewSheetButton className="mt-6" onClick={onAnotherFocus}>Try another focus</NewSheetButton>
      {skipped > 0 && <NewSheetButton secondary onClick={onReplay}>See skipped workouts again</NewSheetButton>}
    </div>
  );
}

function NotEnoughCard({ deck, setup, matches, onAdd, onMore, onReview, onUndo }: {
  deck: DeckState;
  setup: MatchSetup;
  matches: number;
  onAdd: (e: MatchEquipment) => void;
  onMore: () => void;
  onReview: () => void;
  onUndo: () => void;
}) {
  const addable = EQUIPMENT_CHOICES.filter((c) => c.key !== "bodyweight" && !setup.equipment.includes(c.key) && !setup.equipment.includes("gym"));
  return (
    <div className="absolute inset-0 overflow-y-auto rounded-[28px] bg-white px-5 pb-6 pt-8" style={{ boxShadow: "0 10px 30px rgba(20,18,24,.1)" }}>
      <h2 className="m-0 text-center text-[22px] font-extrabold leading-tight">That's every complete {focusTitle(deck.focus)} match</h2>
      <p className="mt-2 text-center text-[15px] leading-[1.4]" style={{ color: MUTED }}>{equipmentLabel(setup.equipment)} · {deck.reason}</p>
      {addable.length > 0 && (
        <>
          <SectionLabel left="Add equipment for more" />
          <div className="flex flex-wrap gap-2">
            {addable.map((c) => <NewSheetChip key={c.key} selected={false} onClick={() => onAdd(c.key)}>+ {c.short}</NewSheetChip>)}
          </div>
        </>
      )}
      <NewSheetButton className="mt-6" onClick={onMore}>Show more matches</NewSheetButton>
      {matches > 0 && <NewSheetButton secondary onClick={onReview}>Review my {matches} {matches === 1 ? "match" : "matches"}</NewSheetButton>}
      {deck.decisions.length > 0 && <button type="button" onClick={onUndo} className="mt-2 h-11 w-full text-[15px] font-bold" style={{ color: MUTED }}>Undo last swipe</button>}
    </div>
  );
}
