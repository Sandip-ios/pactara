import { useEffect, useRef, useState } from "react";
import { ROW_BIG, rowDrag, rowFocus, rowOffset, rowSize, rowTarget } from "@/lib/day-filter-ui";

export type FilterOption = { key: string; name: string };

/**
 * The filter picker under the clip: round stills of the member's own clip, the
 * selected one big and always in the middle. Tap a circle or drag the row; the
 * list decides what is shown, so a new filter is one more entry.
 */
export function CheckInFilterRow(p: {
  filters: readonly FilterOption[];
  index: number;
  /** A still of the clip per filter key; a circle stays dark until its still is ready. */
  stills: Readonly<Record<string, string | undefined>>;
  disabled?: boolean;
  /** The filter that carries the small "NEW" badge, if any. */
  badgeKey?: string | null;
  onSelect: (index: number) => void;
  /** Holding the selected circle still for `holdMs`. */
  onHold?: () => void;
  holdMs?: number;
}) {
  const [position, setPosition] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number; tapped: number | null; moved: boolean; lastX: number; lastT: number; v: number; at: number } | null>(null);
  const hold = useRef(0);
  const live = useRef(p);
  live.current = p;

  const begin = (x: number, target: EventTarget | null) => {
    const now = live.current;
    if (now.disabled) return;
    const hit = target instanceof Element ? target.closest<HTMLElement>("[data-filter-index]") : null;
    const tapped = hit ? Number(hit.dataset["filterIndex"]) : null;
    drag.current = { x, from: now.index, tapped, moved: false, lastX: x, lastT: performance.now(), v: 0, at: now.index };
    window.clearTimeout(hold.current);
    if (tapped === now.index && now.onHold) {
      hold.current = window.setTimeout(() => {
        // A long hold is not a tap.
        if (drag.current) drag.current.tapped = null;
        live.current.onHold?.();
      }, now.holdMs ?? 2000);
    }
  };
  const move = (x: number): boolean => {
    const d = drag.current;
    if (!d) return false;
    const dx = x - d.x;
    if (!d.moved && Math.abs(dx) < 6) return false;
    d.moved = true;
    window.clearTimeout(hold.current);
    const t = performance.now();
    if (t > d.lastT) { d.v = (x - d.lastX) / (t - d.lastT); d.lastX = x; d.lastT = t; }
    const at = rowDrag(d.from, dx, live.current.filters.length);
    d.at = at;
    setPosition(at);
    // The clip follows the row: the filter nearest the middle is the one applied.
    const nearest = Math.round(at);
    if (nearest !== live.current.index) live.current.onSelect(nearest);
    return true;
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    window.clearTimeout(hold.current);
    if (!d) return;
    if (d.moved) {
      const target = rowTarget({ position: d.at, velocity: d.v, count: live.current.filters.length });
      setPosition(null);
      if (target !== live.current.index) live.current.onSelect(target);
    } else if (d.tapped !== null && d.tapped !== live.current.index) {
      live.current.onSelect(d.tapped);
    }
  };
  const handlers = useRef({ begin, move, end });
  handlers.current = { begin, move, end };

  // Touch uses non-passive listeners so the phone never claims the drag; mouse and pen use pointer events.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const start = (e: TouchEvent) => { const t = e.touches[0]; if (t && e.touches.length === 1) handlers.current.begin(t.clientX, e.target); };
    const moving = (e: TouchEvent) => { const t = e.touches[0]; if (t && handlers.current.move(t.clientX) && e.cancelable) e.preventDefault(); };
    const done = () => handlers.current.end();
    const mouseMove = (e: PointerEvent) => { if (e.pointerType !== "touch") handlers.current.move(e.clientX); };
    const mouseUp = (e: PointerEvent) => { if (e.pointerType !== "touch") handlers.current.end(); };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", moving, { passive: false });
    el.addEventListener("touchend", done);
    el.addEventListener("touchcancel", done);
    window.addEventListener("pointermove", mouseMove);
    window.addEventListener("pointerup", mouseUp);
    window.addEventListener("pointercancel", mouseUp);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", moving);
      el.removeEventListener("touchend", done);
      el.removeEventListener("touchcancel", done);
      window.removeEventListener("pointermove", mouseMove);
      window.removeEventListener("pointerup", mouseUp);
      window.removeEventListener("pointercancel", mouseUp);
      window.clearTimeout(hold.current);
    };
  }, []);

  const at = position ?? p.index;
  const dragging = position !== null;
  const ease = dragging ? "" : "transition-[transform,width,height,border-width,border-color,margin] duration-200 ease-out motion-reduce:transition-none";

  return <div ref={root} role="radiogroup" aria-label="Filters" data-testid="filter-row"
    className="pointer-events-auto relative h-[104px] touch-none select-none overflow-clip"
    onPointerDown={(e) => { if (e.pointerType !== "touch") begin(e.clientX, e.target); }}
    onContextMenu={(e) => e.preventDefault()}>
    {p.filters.map((f, i) => {
      const d = i - at;
      const focus = rowFocus(d);
      const size = rowSize(d);
      const selected = i === p.index;
      const still = p.stills[f.key];
      return <button key={f.key} type="button" role="radio" aria-checked={selected} aria-label={f.name} data-filter-index={i} data-filter-key={f.key}
        disabled={p.disabled} tabIndex={selected ? 0 : -1}
        // Taps are handled with the drag; this is for keyboards and screen readers.
        onClick={(e) => { if (e.detail === 0 && !selected) p.onSelect(i); }}
        className={`absolute left-1/2 top-0 flex flex-col items-center outline-hidden ${ease}`}
        style={{ transform: `translateX(calc(-50% + ${rowOffset(d)}px))` }}>
        <span className={`relative block ${ease}`} style={{ width: size, height: size, marginTop: (ROW_BIG - size) / 2 }}>
          <span data-filter-circle className={`block h-full w-full overflow-hidden rounded-full border-solid bg-[#2A2730] ${ease}`}
            style={{ borderWidth: 2 + 3 * focus, borderColor: `rgba(255,255,255,${0.55 + 0.45 * focus})` }}>
            {still && <img src={still} alt="" draggable={false} className="h-full w-full object-cover" />}
          </span>
          {p.badgeKey === f.key && <span data-testid="filter-new-badge" className="absolute -right-2.5 -top-1.5 rounded-full bg-[#7C3AED] px-[6px] py-[3px] text-[10px] font-extrabold leading-none text-[var(--new-white)]">NEW</span>}
        </span>
        <span className={`mt-[7px] whitespace-nowrap font-bold leading-[16px] ${focus > 0.5 ? "text-[13px] text-[var(--new-white)]" : "text-[11px] text-[rgba(255,255,255,.8)] [text-shadow:0_1px_3px_rgba(0,0,0,.55)]"}`}>{f.name}</span>
      </button>;
    })}
  </div>;
}
