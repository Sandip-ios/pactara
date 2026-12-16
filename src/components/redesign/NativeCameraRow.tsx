import { useEffect, useRef, useState } from "react";
import { rowDrag, rowFocus, rowOffset, rowTarget } from "@/lib/day-filter-ui";
import { CAMERA_ROW_BIG, cameraRowSize, cameraRowTop } from "@/lib/native-camera-flow";

export type CameraRowFilter = { key: string; name: string };

/**
 * The native camera's filter row: the record button is the selected filter's slot, the other filters
 * are small round stills on either side, every circle centered on the record button. Tap a circle or
 * drag the row to change the filter; tap the record button to record.
 */
export function NativeCameraRow(p: {
  filters: readonly CameraRowFilter[];
  index: number;
  /** A still of the camera per filter key; a circle stays dark until its still is ready. */
  stills: Readonly<Record<string, string | undefined>>;
  /** The filters cannot be changed (starting, saving). */
  disabled?: boolean;
  /** The filter that carries the small "NEW" badge, if any. */
  badgeKey?: string | null;
  recording: boolean;
  /** 0..1 of the clip recorded so far. */
  share: number;
  secondsLeft: number;
  /** The record button cannot be tapped. */
  busy: boolean;
  onSelect: (index: number) => void;
  onRecord: () => void;
}) {
  const [position, setPosition] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number; tapped: number | null; moved: boolean; lastX: number; lastT: number; v: number; at: number } | null>(null);
  /** A drag that ends on the record button must not start a recording. */
  const dragged = useRef(false);
  const live = useRef(p);
  live.current = p;

  const begin = (x: number, target: EventTarget | null) => {
    const now = live.current;
    dragged.current = false;
    if (now.disabled || now.recording) return;
    const hit = target instanceof Element ? target.closest<HTMLElement>("[data-filter-index]") : null;
    const tapped = hit ? Number(hit.dataset["filterIndex"]) : null;
    drag.current = { x, from: now.index, tapped, moved: false, lastX: x, lastT: performance.now(), v: 0, at: now.index };
  };
  const move = (x: number): boolean => {
    const d = drag.current;
    if (!d) return false;
    const dx = x - d.x;
    if (!d.moved && Math.abs(dx) < 6) return false;
    d.moved = true;
    dragged.current = true;
    const t = performance.now();
    if (t > d.lastT) { d.v = (x - d.lastX) / (t - d.lastT); d.lastX = x; d.lastT = t; }
    const at = rowDrag(d.from, dx, live.current.filters.length);
    d.at = at;
    setPosition(at);
    // The camera follows the row: the filter nearest the middle is the one applied.
    const nearest = Math.round(at);
    if (nearest !== live.current.index) live.current.onSelect(nearest);
    return true;
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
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
    };
  }, []);

  const at = position ?? p.index;
  const ease = position !== null ? "" : "transition-[transform,width,height,margin,opacity] duration-200 ease-out motion-reduce:transition-none";
  const ring = CAMERA_ROW_BIG / 2 - 2.5;

  return <div ref={root} role="radiogroup" aria-label="Filters" data-testid="camera-filter-row"
    className="pointer-events-auto relative h-[107px] w-full touch-none select-none overflow-x-clip"
    onPointerDown={(e) => { if (e.pointerType !== "touch") begin(e.clientX, e.target); }}
    onContextMenu={(e) => e.preventDefault()}>
    {!p.recording && p.filters.map((f, i) => {
      const d = i - at;
      const focus = rowFocus(d);
      const size = cameraRowSize(d);
      const selected = i === p.index;
      const still = p.stills[f.key];
      return <div key={f.key} className={`absolute left-1/2 top-0 flex flex-col items-center ${ease}`}
        style={{ transform: `translateX(calc(-50% + ${rowOffset(d)}px))` }}>
        {/* The selected filter's circle fades out: its slot is the record button. */}
        <button type="button" role="radio" aria-checked={selected} aria-label={f.name} data-filter-index={i} data-filter-key={f.key}
          disabled={p.disabled} tabIndex={selected ? -1 : 0}
          // Taps are handled with the drag; this is for keyboards and screen readers.
          onClick={(e) => { if (e.detail === 0 && !selected) p.onSelect(i); }}
          className={`relative block shrink-0 rounded-full outline-hidden ${ease}`}
          style={{ width: size, height: size, marginTop: cameraRowTop(d), opacity: 1 - focus, pointerEvents: focus > 0.5 ? "none" : "auto" }}>
          <span data-filter-circle className="block h-full w-full overflow-hidden rounded-full border-2 border-solid border-[rgba(255,255,255,.55)] bg-[#2A2730]">
            {still && <img src={still} alt="" draggable={false} className="h-full w-full object-cover" />}
          </span>
          {p.badgeKey === f.key && <span data-testid="filter-new-badge" className="absolute -right-2.5 -top-1.5 rounded-full bg-[#7C3AED] px-[6px] py-[3px] text-[10px] font-extrabold leading-none text-[var(--new-white)]">NEW</span>}
        </button>
        <span className={`mt-[7px] whitespace-nowrap font-bold leading-[16px] [text-shadow:0_1px_3px_rgba(0,0,0,.55)] ${focus > 0.5 ? "text-[13px] text-[var(--new-white)]" : "text-[11px] text-[rgba(255,255,255,.8)]"}`}>{f.name}</span>
      </div>;
    })}
    <div className="absolute left-1/2 top-0 -translate-x-1/2" style={{ width: CAMERA_ROW_BIG, height: CAMERA_ROW_BIG }}>
      <svg className="pointer-events-none absolute inset-0" width={CAMERA_ROW_BIG} height={CAMERA_ROW_BIG} viewBox={`0 0 ${CAMERA_ROW_BIG} ${CAMERA_ROW_BIG}`} aria-hidden>
        <circle cx={CAMERA_ROW_BIG / 2} cy={CAMERA_ROW_BIG / 2} r={ring} stroke="#FFFFFF" strokeWidth="5" fill="none" />
        {p.recording && <circle cx={CAMERA_ROW_BIG / 2} cy={CAMERA_ROW_BIG / 2} r={ring} stroke="#7C3AED" strokeWidth="5" fill="none" strokeLinecap="round"
          pathLength="1" strokeDasharray={`${p.share} 1`} transform={`rotate(-90 ${CAMERA_ROW_BIG / 2} ${CAMERA_ROW_BIG / 2})`} />}
      </svg>
      <button type="button" data-testid="camera-record" disabled={p.busy || p.recording}
        aria-label={p.recording ? "Recording" : "Start recording"}
        onClick={() => { if (dragged.current) { dragged.current = false; return; } p.onRecord(); }}
        className="absolute inset-[11px] flex items-center justify-center rounded-full bg-[var(--new-red)] text-[28px] font-extrabold text-[var(--new-white)] outline-hidden">
        {p.recording ? p.secondsLeft : ""}
      </button>
    </div>
  </div>;
}
