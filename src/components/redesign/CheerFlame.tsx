import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Flame } from "lucide-react";
import { doubleTapCheer, nextTap, DOUBLE_TAP_MS, type Tap } from "@/lib/double-tap";
import "./cheer-flame.css";

/** lucide's Flame outline, reused for the big double-tap flame. */
const FLAME_PATH = "M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4";
const DOTS = Array.from({ length: 8 }, (_, i) => i * 45);

/** The row flame. Fills orange when cheered and plays the pop + dot burst only when a cheer is added. */
export function CheerFlameBurst({ cheered }: { cheered: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const was = useRef(cheered);
  useEffect(() => {
    const added = cheered && !was.current;
    was.current = cheered;
    const el = ref.current;
    if (!el) return;
    el.classList.remove("cheer-pop");
    if (!added) return;
    // Restart the animation even when the last one has not finished.
    void el.offsetWidth;
    el.classList.add("cheer-pop");
  }, [cheered]);
  return (
    <span ref={ref} className="cheer-flame">
      <Flame className={`!size-[22px] ${cheered ? "fill-[var(--new-orange-icon)] text-[var(--new-orange-icon)]" : "text-[var(--new-ink-deep)]"}`} strokeWidth={2} aria-hidden />
      <span className="cheer-dots" aria-hidden>
        {DOTS.map((a) => <i key={a} style={{ ["--cheer-a" as string]: `${a}deg` }} />)}
      </span>
    </span>
  );
}

function BigFlame({ onDone }: { onDone: () => void }) {
  const id = useId();
  return (
    <svg className="cheer-big" viewBox="0 0 24 24" aria-hidden onAnimationEnd={onDone} data-testid="cheer-big-flame">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FDBA74" />
          <stop offset="0.5" stopColor="#F97316" />
          <stop offset="1" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <path d={FLAME_PATH} fill={`url(#${id})`} stroke="#FFFFFF" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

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
  const [burst, setBurst] = useState(0);
  const pending = useRef<Tap | null>(null);
  const timer = useRef<number | null>(null);
  const live = useRef({ cheered, cheer });
  live.current = { cheered, cheer };
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);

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
      if (plan.flame) setBurst((n) => n + 1);
      if (plan.cheer) live.current.cheer?.();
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
  return { onClickCapture, flame: burst > 0 ? <BigFlame key={burst} onDone={() => setBurst(0)} /> : null };
}

/** Media wrapper for cards whose FeedCardActions sits under a photo, video or carousel. */
export function CheerMedia({ cheered, cheer, children, className = "" }: { cheered: boolean; cheer: (() => void) | undefined; children: ReactNode; className?: string }) {
  const tap = useDoubleTapCheer(cheered, cheer);
  return (
    <div className={`cheer-media ${className}`} onClickCapture={tap.onClickCapture} onDoubleClick={(e) => e.preventDefault()}>
      {children}
      {tap.flame}
    </div>
  );
}
