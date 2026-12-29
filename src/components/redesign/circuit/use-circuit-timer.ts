import { useEffect, useRef, useState } from "react";
import { countdownBeep, mixWithMusic, periodSwitched, primeRestSound } from "@/components/workout/RestAlarm";
import { getActiveWorkout, updateActiveWorkout, type ActiveWorkout } from "@/lib/active-workout";
import { msLeft, pauseRun, resumeRun, skipRun, startCircuit, startSingle, tickRun } from "@/lib/circuit-live";
import { isNative } from "@/lib/native";

const TICK_MS = 100;

/** Keeps the screen on while `on`; quietly does nothing where the browser cannot. */
function useScreenOn(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let lock: WakeLockSentinel | null = null;
    let left = false;
    const ask = () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      navigator.wakeLock?.request("screen").then((l) => {
        if (left) void l.release().catch(() => undefined);
        else lock = l;
      }).catch(() => undefined);
    };
    ask();
    // The lock is lost whenever the app leaves the screen.
    document.addEventListener("visibilitychange", ask);
    return () => {
      left = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => undefined);
    };
  }, [on]);
}

/**
 * Runs the circuit timer while the logger is on screen. The clock decides
 * (circuit-live.ts); this only looks at it ten times a second, makes the
 * sounds, and pauses when the app goes to the background, when a call or the
 * lock screen takes over, and when the logger is left or minimized.
 */
export function useCircuitTimer(w: ActiveWorkout) {
  const run = w.circuitRun ?? null;
  const running = !!run && run.endsAt !== null;
  const [now, setNow] = useState(() => Date.now());
  const seen = useRef(Date.now());
  const beeped = useRef("");
  useScreenOn(running);

  useEffect(() => {
    if (!running) return;
    mixWithMusic(true);
    seen.current = Date.now();
    const pause = () => updateActiveWorkout((x) => pauseRun(x, Date.now(), seen.current));
    const tick = () => {
      const at = Date.now();
      const cur = getActiveWorkout();
      if (!cur?.circuitRun || cur.circuitRun.endsAt === null) return;
      const r = tickRun(cur, at, seen.current);
      seen.current = at;
      if (r.w !== cur) updateActiveWorkout(() => r.w);
      const last = r.entered[r.entered.length - 1];
      if (last) periodSwitched(last === "done" ? "done" : last === "work" ? "work" : "rest");
      const next = r.w.circuitRun;
      if (next && next.endsAt !== null) {
        const left = Math.ceil(msLeft(next, at) / 1000);
        const key = `${next.endsAt}-${left}`;
        if (left >= 1 && left <= 3 && left < next.total && beeped.current !== key) {
          beeped.current = key;
          countdownBeep();
        }
      }
      setNow(at);
    };
    tick();
    const timer = window.setInterval(tick, TICK_MS);
    const onHide = () => { if (document.visibilityState === "hidden") pause(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", pause);
    let gone = false;
    let off: (() => void) | null = null;
    if (isNative()) {
      void import("@capacitor/app").then(({ App }) => App.addListener("appStateChange", ({ isActive }) => { if (!isActive) pause(); })).then((h) => {
        if (gone) void h.remove();
        else off = () => void h.remove();
      }).catch(() => undefined);
    }
    return () => {
      gone = true;
      off?.();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", pause);
      mixWithMusic(false);
    };
  }, [running]);

  // Leaving the logger, also by minimizing it, pauses.
  useEffect(() => () => updateActiveWorkout((x) => pauseRun(x, Date.now(), seen.current)), []);

  const act = (fn: (x: ActiveWorkout, at: number) => ActiveWorkout) => {
    const at = Date.now();
    seen.current = at;
    setNow(at);
    updateActiveWorkout((x) => fn(x, at));
  };
  // The Start or Resume tap is what lets iPhones play the beeps.
  const withSound = (fn: (x: ActiveWorkout, at: number) => ActiveWorkout) => {
    primeRestSound();
    act(fn);
  };
  return {
    now,
    run,
    running,
    start: (id: string) => withSound((x, at) => startCircuit(x, id, at)),
    startOne: (key: string, round: number) => withSound((x, at) => startSingle(x, key, round, at)),
    pause: () => act((x, at) => pauseRun(x, at)),
    resume: () => withSound(resumeRun),
    skip: () => act(skipRun),
  };
}
export type CircuitTimer = ReturnType<typeof useCircuitTimer>;
