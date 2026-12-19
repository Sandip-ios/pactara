import { forwardRef, memo, useEffect, useId, useRef, type MouseEvent, type MutableRefObject, type ReactNode } from "react";
import { Flame } from "lucide-react";
import { doubleTapCheer, nextTap, DOUBLE_TAP_MS, type Tap } from "@/lib/double-tap";
import { afterNextPaint, BIG_FLAME_MS, BIG_FLAME_REDUCED_MS, bigFlameKeyframes, CHEER_DOT_EASING, CHEER_DOT_MS, CHEER_POP_MS, cheerDotKeyframes, cheerDotPose, cheerPopKeyframes } from "@/lib/cheer-flame-motion";
import "./cheer-flame.css";

/** lucide's Flame outline, reused for the big double-tap flame. */
const FLAME_PATH = "M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4";
const DOTS = Array.from({ length: 8 }, (_, i) => i * 45);
/** Soft glow under the big flame: widening copies of the outline stand in for a blurred shadow. */
const GLOW_WIDTHS = [0.6, 1.4, 2.3, 3.3, 4.4, 5.6, 6.9, 8.2];
/** How long a promoted layer is kept after a touch that did not lead to an animation. */
const ARMED_MS = 1500;

const reducedMotion = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export type CheerPopHandle = {
  /** Promote the layers ahead of time (finger down). */
  arm: () => void;
  /** Play the pop + dot burst now. */
  play: () => void;
};

/** The row flame. Fills orange when cheered and plays the pop + dot burst only when a cheer is added. */
export function CheerFlameBurst({ cheered, handle }: { cheered: boolean; handle?: MutableRefObject<CheerPopHandle | null> }) {
  const ref = useRef<HTMLSpanElement>(null);
  const was = useRef(cheered);
  const anims = useRef<Animation[]>([]);
  const timer = useRef<number | null>(null);
  const frame = useRef<number | null>(null);

  const api = useRef<CheerPopHandle & { stop: () => void }>(null!);
  if (!api.current) {
    const clearTimer = () => { if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; } };
    const stop = () => {
      const list = anims.current;
      anims.current = [];
      list.forEach((a) => a.cancel());
    };
    const disarm = () => { timer.current = null; if (anims.current.length === 0) ref.current?.removeAttribute("data-armed"); };
    const arm = () => {
      const el = ref.current;
      if (!el || reducedMotion()) return;
      el.setAttribute("data-armed", "");
      clearTimer();
      timer.current = window.setTimeout(disarm, ARMED_MS);
    };
    const play = () => {
      const el = ref.current;
      const icon = el?.querySelector<HTMLElement>(".cheer-flame-icon");
      if (!el || !icon || typeof icon.animate !== "function" || reducedMotion()) return;
      stop();
      clearTimer();
      el.setAttribute("data-armed", "");
      const list = [icon.animate(cheerPopKeyframes(), { duration: CHEER_POP_MS, fill: "both" })];
      el.querySelectorAll<HTMLElement>(".cheer-dots > i").forEach((dot, i) => {
        list.push(dot.animate(cheerDotKeyframes(DOTS[i] ?? 0), { duration: CHEER_DOT_MS, easing: CHEER_DOT_EASING, fill: "both" }));
      });
      anims.current = list;
      Promise.all(list.map((a) => a.finished)).then(() => {
        if (anims.current !== list) return;
        stop();
        el.removeAttribute("data-armed");
      }).catch(() => { /* cancelled by a restart or an un-cheer */ });
    };
    api.current = { arm, play, stop };
  }

  useEffect(() => {
    if (!handle) return;
    handle.current = api.current;
    return () => { handle.current = null; };
  }, [handle]);

  useEffect(() => {
    const added = cheered && !was.current;
    was.current = cheered;
    if (!added) { api.current.stop(); return; }
    // The tap on the flame already started it.
    if (anims.current.length > 0) return;
    // Cheered from elsewhere (double-tap): promote now, start on the next frame.
    api.current.arm();
    frame.current = window.requestAnimationFrame(() => { frame.current = null; api.current.play(); });
  }, [cheered]);

  useEffect(() => () => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    if (timer.current !== null) window.clearTimeout(timer.current);
    api.current.stop();
  }, []);

  return (
    <span ref={ref} className="cheer-flame">
      <span className="cheer-flame-icon">
        <Flame className={`!size-[22px] ${cheered ? "fill-[var(--new-orange-icon)] text-[var(--new-orange-icon)]" : "text-[var(--new-ink-deep)]"}`} strokeWidth={2} aria-hidden />
      </span>
      <span className="cheer-dots" aria-hidden>
        {DOTS.map((a) => <i key={a} style={{ transform: cheerDotPose(a) }} />)}
      </span>
    </span>
  );
}

/**
 * The big flame. Always mounted (hidden) and never re-rendered, so a cheer flipping on the card
 * cannot remount it mid-animation. The wrapper is the only animated element.
 */
const BigFlame = memo(forwardRef<HTMLSpanElement>(function BigFlame(_props, ref) {
  const id = useId();
  return (
    <span ref={ref} className="cheer-big" aria-hidden data-testid="cheer-big-flame">
      <svg viewBox="-4.8 -4.8 33.6 33.6">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FDBA74" />
            <stop offset="0.5" stopColor="#F97316" />
            <stop offset="1" stopColor="#EA580C" />
          </linearGradient>
        </defs>
        <g transform="translate(0 1.2)" fill="#EA580C" stroke="#EA580C" strokeLinecap="round" strokeLinejoin="round">
          {GLOW_WIDTHS.map((w) => <path key={w} d={FLAME_PATH} strokeWidth={w} opacity={0.07} />)}
        </g>
        <path d={FLAME_PATH} fill={`url(#${id})`} stroke="#FFFFFF" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}));

/** A small control drawn over the media (sound, retry) keeps its instant tap. */
function onSmallControl(target: EventTarget, root: HTMLElement) {
  if (!(target instanceof Element)) return false;
  const control = target.closest("button, a, [role='button']");
  if (!control || control === root || !root.contains(control)) return false;
  return control.getBoundingClientRect().width < root.getBoundingClientRect().width / 2;
}

/**
 * Wraps a card's media. A double-tap shows the big flame and adds a cheer (never removes one);
 * a single tap does what it did before, handed on once the double-tap window has passed.
 */
export function useDoubleTapCheer(cheered: boolean, cheer: (() => void) | undefined) {
  const flameRef = useRef<HTMLSpanElement>(null);
  const anim = useRef<Animation | null>(null);
  const armTimer = useRef<number | null>(null);
  const pending = useRef<Tap | null>(null);
  const timer = useRef<number | null>(null);
  const live = useRef({ cheered, cheer });
  live.current = { cheered, cheer };
  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    if (armTimer.current !== null) window.clearTimeout(armTimer.current);
    anim.current?.cancel();
    anim.current = null;
  }, []);

  /** Finger down: give the hidden flame its own layer before any double-tap can complete. */
  const onPointerDownCapture = () => {
    const el = flameRef.current;
    if (!el || !live.current.cheer) return;
    el.setAttribute("data-armed", "");
    if (armTimer.current !== null) window.clearTimeout(armTimer.current);
    armTimer.current = window.setTimeout(() => {
      armTimer.current = null;
      if (!anim.current) el.removeAttribute("data-armed");
    }, ARMED_MS);
  };

  const playFlame = () => {
    const el = flameRef.current;
    if (!el || typeof el.animate !== "function") return;
    el.setAttribute("data-armed", "");
    anim.current?.cancel();
    const reduced = reducedMotion();
    const run = el.animate(bigFlameKeyframes(reduced), { duration: reduced ? BIG_FLAME_REDUCED_MS : BIG_FLAME_MS, fill: "both" });
    anim.current = run;
    run.onfinish = () => {
      if (anim.current !== run) return;
      anim.current = null;
      el.removeAttribute("data-armed");
      run.cancel();
    };
  };

  const onClickCapture = (e: MouseEvent<HTMLElement>) => {
    // Keyboard activation and our own handed-on tap carry no click count: let them through.
    if (e.detail === 0 || !live.current.cheer) return;
    if (onSmallControl(e.target, e.currentTarget)) return;
    e.preventDefault();
    e.stopPropagation();
    const step = nextTap(pending.current, { at: e.timeStamp, x: e.clientX, y: e.clientY });
    pending.current = step.pending;
    if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; }
    if (step.double) {
      const plan = doubleTapCheer(live.current.cheered, !!live.current.cheer);
      // Flame first; the cheer (state update, server call, haptic) waits until that frame is out.
      if (plan.flame) playFlame();
      if (plan.cheer) afterNextPaint(() => { if (!live.current.cheered) live.current.cheer?.(); });
      return;
    }
    const target = e.target;
    timer.current = window.setTimeout(() => {
      timer.current = null;
      pending.current = null;
      if (!(target instanceof Element) || !target.isConnected) return;
      if (target instanceof HTMLElement) target.click();
      else target.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    }, DOUBLE_TAP_MS);
  };
  return { onClickCapture, onPointerDownCapture, flame: <BigFlame ref={flameRef} /> };
}

/** Media wrapper for cards whose FeedCardActions sits under a photo, video or carousel. */
export function CheerMedia({ cheered, cheer, children, className = "" }: { cheered: boolean; cheer: (() => void) | undefined; children: ReactNode; className?: string }) {
  const tap = useDoubleTapCheer(cheered, cheer);
  return (
    <div className={`cheer-media ${className}`} onClickCapture={tap.onClickCapture} onPointerDownCapture={tap.onPointerDownCapture} onDoubleClick={(e) => e.preventDefault()}>
      {children}
      {tap.flame}
    </div>
  );
}
