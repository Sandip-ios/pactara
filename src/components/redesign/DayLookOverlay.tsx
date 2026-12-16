import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FONT_STACK, FRONT_DIM, PROBE, loadDayFont, visibleView, type DayLook } from "@/lib/day-filter";
import { CAP_TOP, wordRuns } from "@/lib/day-look-draw";

/**
 * The plain stand-in for the preview canvas when it cannot draw: the same 30% darkening and the
 * same word (size, stretch, color, place) as ordinary text over the clip. Placed in the clip's own
 * pixels and scaled like the clip, so it lands where the canvas would have put it.
 */
export function DayLookOverlay(p: { look: DayLook; word: string; color: string; clipW: number; clipH: number; boxW: number; boxH: number }) {
  const probe = useRef<HTMLSpanElement>(null);
  const [advance, setAdvance] = useState(0);
  const [font, setFont] = useState(false);
  const text = p.word.trim();
  const shown = p.look !== "none" && p.clipW > 0 && p.clipH > 0 && p.boxW > 0 && p.boxH > 0;
  useEffect(() => { void loadDayFont().then(() => setFont(true)); }, []);
  // The word's width at the measuring size, read again whenever the word, the face or the overlay itself appears.
  useLayoutEffect(() => {
    const width = probe.current?.getBoundingClientRect().width ?? 0;
    setAdvance(Number.isFinite(width) ? width : 0);
  }, [text, font, shown]);
  if (!shown) return null;
  const cover = Math.max(p.boxW / p.clipW, p.boxH / p.clipH);
  const view = visibleView(p.clipW, p.clipH, p.boxW, p.boxH);
  const runs = wordRuns(p.look, text, p.clipW, p.clipH, view, advance > 0 ? { width: advance } : {});
  return <div aria-hidden data-testid="day-look-overlay" className="pointer-events-none absolute inset-0 overflow-hidden">
    <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${FRONT_DIM})` }} />
    <span ref={probe} className="invisible absolute left-0 top-0 whitespace-nowrap" style={{ fontFamily: FONT_STACK, fontSize: PROBE, lineHeight: 1 }}>{text}</span>
    <div className="absolute left-1/2 top-1/2" style={{ width: p.clipW, height: p.clipH, transform: `translate(-50%, -50%) scale(${cover})` }}>
      {runs.map((run, i) => <span key={i} data-testid="day-look-overlay-word" className="absolute whitespace-nowrap" style={{
        left: run.x, top: run.top - CAP_TOP * run.size * run.stretch,
        fontFamily: FONT_STACK, fontSize: run.size, lineHeight: 1, opacity: run.alpha,
        transform: `translateX(-50%) scaleY(${run.stretch})`, transformOrigin: "top center",
        ...(run.mode === "fill" ? { color: p.color } : { color: "transparent", WebkitTextStroke: `${run.lineWidth}px ${p.color}` }),
      }}>{text}</span>)}
    </div>
  </div>;
}
