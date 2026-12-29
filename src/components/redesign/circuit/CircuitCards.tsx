import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Check, MoreHorizontal, Pause, Play, SkipForward } from "lucide-react";
import type { ActiveWorkout, LiveExercise, LiveSet } from "@/lib/active-workout";
import { circuitIsDone, currentRound, isTimedCircuit, msLeft, roundDone, rowState, timerView, type LiveCircuit } from "@/lib/circuit-live";
import type { LibraryExercise } from "@/lib/exercise-library";
import { canCheckOffSet, fmtClock, fmtDurationShort, missingSetField } from "@/lib/lift-rules";
import { hapticLight } from "@/lib/native";
import { circuitName, roundsText } from "@/lib/workout-circuit";
import { CircuitIcon, CircuitThumb } from "./CircuitBits";
import type { CircuitTimer } from "./use-circuit-timer";

export type NumberBox = (p: { id: string; ring?: boolean; value: number | null; bg: string; decimal?: boolean; placeholder: string; ariaLabel: string; onChange: (v: number | null) => void }) => React.ReactNode;
type Props = {
  w: ActiveWorkout;
  block: LiveCircuit;
  lib: ReadonlyMap<string, LibraryExercise>;
  timer: CircuitTimer;
  onMenu: () => void;
  onToggle: (ex: LiveExercise, set: LiveSet) => void;
  onField: (ex: LiveExercise, setId: string, patch: Partial<LiveSet>) => void;
  NumBox: NumberBox;
};

const RING = 90;
const LENGTH = 2 * Math.PI * RING;
const TONES = { ready: { ring: "#F59E0B", text: "#B45309" }, work: { ring: "#7C3AED", text: "#6D28D9" }, rest: { ring: "#16A34A", text: "#15803D" } } as const;

/** One circuit in the logger: it runs itself when every exercise has a time, else its rounds are checked off by hand. */
export function CircuitCard(p: Props) {
  if (circuitIsDone(p.w, p.block)) return <DoneCard {...p} />;
  return isTimedCircuit(p.block.items) ? <TimedCard {...p} /> : <RepsCard {...p} />;
}

function HowTo({ ex, w }: { ex: LiveExercise; w: ActiveWorkout }) {
  return <Link to="/exercises/$exerciseId" params={{ exerciseId: ex.exerciseId }} search={{ tab: "howto", ...(w.workoutId ? { workout: w.workoutId } : {}) }} className="cir-name">{ex.name}</Link>;
}

function More({ block, onMenu }: Pick<Props, "block" | "onMenu">) {
  return <button type="button" className="cir-more" aria-label={`More options for this ${circuitName(block.items.length).toLowerCase()}`} onClick={onMenu}><MoreHorizontal size={22} /></button>;
}

function DoneCard({ block, onMenu }: Props) {
  const total = block.items.length * block.circuit.rounds;
  const done = block.items.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  return (
    <section className="cir-card cir-done" aria-label={`${circuitName(block.items.length)} done`}>
      <span className="cir-icon" aria-hidden><Check size={22} strokeWidth={3} /></span>
      <span className="cir-head-text">
        <strong>{circuitName(block.items.length)} done</strong>
        <small>{roundsText(block.circuit.rounds)} · {done === total ? `${block.items.length} exercises` : `${done} of ${total} done`}</small>
      </span>
      <More block={block} onMenu={onMenu} />
    </section>
  );
}

function TimedCard({ w, block, lib, timer, onMenu, onToggle }: Props) {
  const run = timer.run?.circuitId === block.circuit.id ? timer.run : null;
  const view = timerView(block, run, timer.now);
  const tone = TONES[view.tone];
  return (
    <>
      <section className="cir-card cir-timer" aria-label={circuitName(block.items.length)}>
        <div className="cir-line"><b>{view.left}</b><span>{view.right}</span></div>
        <div className="cir-segs" aria-hidden>
          {view.segments.map((s, i) => <span key={i} className={`cir-seg${s === "done" ? " is-done" : s === "todo" ? "" : " is-now"}`}>{typeof s === "number" && <i style={{ width: `${s * 100}%` }} />}</span>)}
        </div>
        <div className="cir-ring" role="timer" aria-live="off" aria-label={`${view.label} ${view.big}`}>
          <svg viewBox="0 0 192 192" aria-hidden>
            <circle cx="96" cy="96" r={RING} fill="none" stroke="#EDE9FE" strokeWidth="12" />
            <circle cx="96" cy="96" r={RING} fill="none" stroke={tone.ring} strokeWidth="12" strokeLinecap="round" strokeDasharray={LENGTH} strokeDashoffset={LENGTH * (1 - view.ring)} style={view.ring > 0 ? undefined : { visibility: "hidden" }} />
          </svg>
          <span className="cir-ring-text" aria-hidden><small style={{ color: tone.text }}>{view.label}</small><b className={view.big.length > 4 ? "is-long" : undefined}>{view.big}</b></span>
        </div>
        <h3>{view.title}</h3>
        <p>{view.sub}</p>
        <p className="sr-only" role="status">{timer.running ? view.spoken : run ? "Paused." : ""}</p>
        {run ? (
          <div className="cir-actions">
            {timer.running
              ? <button type="button" className="cir-btn is-main" onClick={timer.pause}><Pause size={18} aria-hidden />Pause</button>
              : <button type="button" className="cir-btn is-main" onClick={timer.resume}><Play size={16} fill="currentColor" aria-hidden />Resume</button>}
            <button type="button" className="cir-btn is-soft" onClick={timer.skip}><SkipForward size={17} aria-hidden />{view.skip}</button>
          </div>
        ) : (
          <div className="cir-actions is-one">
            <button type="button" className="cir-btn is-main" onClick={() => timer.start(block.circuit.id)}><Play size={16} fill="currentColor" aria-hidden />Start circuit</button>
          </div>
        )}
      </section>
      <div>
        <div className="cir-list-head"><span>{view.list}</span><More block={block} onMenu={onMenu} /></div>
        <ul className="cir-rows cir-list">
          {block.items.map((ex) => {
            const row = rowState(block, run, view, ex);
            const set = ex.sets[view.round];
            return (
              <li key={ex.key} className={row.status === "now" ? "is-now" : undefined} aria-current={row.status === "now" ? "step" : undefined}>
                <CircuitThumb name={ex.name} image={ex.imageStart} ex={lib.get(ex.exerciseId)} />
                <span className="min-w-0 flex-1"><HowTo ex={ex} w={w} /><small>{row.text}</small></span>
                {row.status === "now" && <span className="cir-time" aria-hidden>{view.label === "Switch sides" ? "Switch" : view.big}</span>}
                {set && (row.status === "done" || row.status === "skipped") && (
                  <button type="button" className={`cir-check${set.done ? " is-done" : ""}`} aria-pressed={set.done} aria-label={`Mark ${ex.name} ${set.done ? "not done" : "done"}`} onClick={() => onToggle(ex, set)}>
                    {set.done && <Check size={18} strokeWidth={3} />}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

function RepsCard({ w, block, lib, timer, onMenu, onToggle, onField, NumBox }: Props) {
  const { rounds, restAfterRound } = block.circuit;
  const n = block.items.length;
  const auto = currentRound(block.items, rounds) ?? rounds - 1;
  // A tapped round stays open until the workout itself moves on to another one.
  const [picked, setPicked] = useState<{ round: number; at: number } | null>(null);
  const round = picked && picked.at === auto && picked.round < rounds ? picked.round : auto;
  const [need, setNeed] = useState<string | null>(null);
  const name = circuitName(n);
  const between = block.items.slice(0, -1).find((e) => e.restSeconds > 0)?.restSeconds ?? 0;
  const next = block.items.find((e) => !e.sets[round]?.done);
  const line = `Do ${n === 2 ? "both" : `all ${n}`} in a row${restAfterRound && round + 1 < rounds ? `, then rest ${restAfterRound} sec` : ""}`;
  return (
    <section className="cir-card cir-reps" aria-label={`${name}, round ${round + 1} of ${rounds}`}>
      <div className="cir-reps-head">
        <CircuitIcon />
        <span className="cir-head-text"><strong>{name} · Round {round + 1} of {rounds}</strong><small>{between ? `Rest ${between} sec between${restAfterRound && round + 1 < rounds ? `, ${restAfterRound} sec after the round` : ""}` : line}</small></span>
        <More block={block} onMenu={onMenu} />
      </div>
      <div className="cir-segs" role="group" aria-label="Rounds">
        {Array.from({ length: rounds }, (_, r) => {
          const complete = roundDone(block.items, r);
          const part = block.items.filter((e) => e.sets[r]?.done).length / n;
          return (
            <button key={r} type="button" className="cir-seg-tap" aria-pressed={picked !== null && r === round && r !== auto} aria-label={`Show round ${r + 1}${complete ? ", done" : ""}`} onClick={() => setPicked(r === auto ? null : { round: r, at: auto })}>
              <span className={`cir-seg${complete ? " is-done" : r === auto || part ? " is-now" : ""}`}>{!complete && part > 0 && <i style={{ width: `${part * 100}%` }} />}</span>
            </button>
          );
        })}
      </div>
      <div className="cir-grid is-labels" aria-hidden><span className="cir-thumb-slot" /><span /><span>{w.unit.toUpperCase()}</span><span>REPS</span><span /></div>
      <ul className="cir-rows">
        {block.items.map((ex) => {
          const set = ex.sets[round];
          if (!set) return null;
          const timed = ex.logType === "timed";
          const on = timer.run?.single && timer.run.exKey === ex.key && timer.run.round === round ? timer.run : null;
          const missing = need === set.id && !set.done ? missingSetField(set, ex) : null;
          const bg = set.done ? "#DCFCE7" : "#F0EDE8";
          const tap = () => {
            if (set.done || canCheckOffSet(set, ex)) { setNeed(null); onToggle(ex, set); return; }
            void hapticLight();
            setNeed(set.id);
            document.getElementById(`${set.id}-${missingSetField(set, ex) === "weight" ? "weight" : "amount"}`)?.focus();
          };
          return (
            <li key={ex.key} data-circuit-row data-done={set.done || undefined}>
              <div className="cir-grid">
                <CircuitThumb name={ex.name} image={ex.imageStart} ex={lib.get(ex.exerciseId)} />
                <span className="min-w-0"><HowTo ex={ex} w={w} />{ex.eachSide && <small className="block pl-[3px] text-[12px] text-[#78716C]">{on ? (on.phase === "switch" ? "Switch sides" : `Side ${on.side} of 2`) : "each side"}</small>}</span>
                {timed ? (
                  <span className={`cir-timed${set.done ? " is-done" : on ? " is-on" : ""}`} role={on ? "timer" : undefined} aria-live="off">
                    {on ? fmtClock(Math.ceil(msLeft(on, timer.now) / 1000)) : fmtDurationShort(set.seconds ?? 30)}
                  </span>
                ) : (
                  <>
                    <NumBox id={`${set.id}-weight`} ring={missing === "weight"} value={set.weight === 0 && !set.done ? null : set.weight} bg={bg} decimal placeholder={ex.loadable ? "" : "—"} ariaLabel={`${ex.name} weight in ${w.unit}`} onChange={(v) => onField(ex, set.id, { weight: v })} />
                    <NumBox id={`${set.id}-amount`} ring={missing === "reps"} value={set.reps === 0 && !set.done ? null : set.reps} bg={bg} placeholder="" ariaLabel={`${ex.name} reps`} onChange={(v) => onField(ex, set.id, { reps: v == null ? null : Math.round(v) })} />
                  </>
                )}
                {timed && !set.done ? (
                  <button type="button" className="cir-check is-play" aria-label={on ? (timer.running ? `Pause ${ex.name}` : `Resume ${ex.name}`) : `Start ${ex.name}, ${fmtDurationShort(set.seconds ?? 30)}`} onClick={() => (on ? (timer.running ? timer.pause() : timer.resume()) : timer.startOne(ex.key, round))}>
                    {on && timer.running ? <Pause size={17} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                  </button>
                ) : (
                  <span className="relative">
                    <button type="button" className={`cir-check${set.done ? " is-done" : next?.key === ex.key ? " is-next" : ""}`} aria-pressed={set.done} aria-label={`Mark ${ex.name} ${set.done ? "not done" : "done"}`} onClick={tap}>
                      {set.done && <Check size={18} strokeWidth={3} />}
                    </button>
                    {set.done && set.pr && <span className="absolute -right-2 -top-1.5 rounded-full px-1.5 py-px text-[10px] font-extrabold leading-[14px]" style={{ background: "#F59E0B", color: "#FFFFFF" }}>PR</span>}
                  </span>
                )}
              </div>
              {missing && <p role="status" className="cir-need">Add the {missing}, then tap the box.</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
