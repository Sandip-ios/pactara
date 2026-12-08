import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { NewSheet, NewSheetButton } from "./NewSheet";
import { endDateBounds, formatEndDate, monthLabel, monthWeeks, pactDaysThrough, pactLengthLabel } from "@/lib/pact-end-date";
import "./pact-end-date.css";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];
const ym = (iso: string) => ({ y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) - 1 });

/** Full-width card under the 30/60/90 tiles; selected once an end date is set. */
export function PactEndDateCard({ today, endDate, onOpen }: { today: string; endDate: string | null; onOpen: () => void }) {
  if (endDate) return <button type="button" className="pact-end-card selected" onClick={onOpen} aria-label={`End date ${formatEndDate(endDate)}. Change`}>
    <span className="pact-end-tile" aria-hidden><CalendarDays size={24} /></span>
    <span className="pact-end-copy"><strong>{formatEndDate(endDate)}</strong><span>{pactLengthLabel(pactDaysThrough(today, endDate))}</span></span>
    <span className="pact-end-change">Change</span>
  </button>;
  return <button type="button" className="pact-end-card" onClick={onOpen}>
    <span className="pact-end-tile" aria-hidden><CalendarDays size={24} /></span>
    <span className="pact-end-copy"><strong>Pick an end date</strong><span>Getting ready for a wedding, trip or big day?</span></span>
    <ChevronRight size={20} className="pact-end-chevron" aria-hidden />
  </button>;
}

export function PactEndDateSheet({ open, onOpenChange, today, endDate, onSet }: { open: boolean; onOpenChange: (o: boolean) => void; today: string; endDate: string | null; onSet: (iso: string) => void }) {
  const { min, max } = endDateBounds(today);
  const [picked, setPicked] = useState<string | null>(endDate);
  const [view, setView] = useState(ym(endDate ?? min));
  useEffect(() => { if (open) { setPicked(endDate); setView(ym(endDate ?? min)); } }, [open, endDate, min]);
  const minV = ym(min), maxV = ym(max);
  const idx = (v: { y: number; m: number }) => v.y * 12 + v.m;
  const shift = (n: number) => setView(v => { const t = idx(v) + n; return { y: Math.floor(t / 12), m: t % 12 }; });
  return <NewSheet open={open} onOpenChange={onOpenChange} title="Pick an end date" hideTitle
    footer={<>
      <div className="pact-end-foot"><span>{picked ? formatEndDate(picked) : "No date picked"}</span>{picked && <strong>{pactLengthLabel(pactDaysThrough(today, picked))}</strong>}</div>
      <NewSheetButton disabled={!picked} onClick={() => { if (picked) { onSet(picked); onOpenChange(false); } }}>Set end date</NewSheetButton>
    </>}>
    <div className="pact-end-head">
      <h2 aria-hidden>Pick an end date</h2>
      <div className="pact-end-nav">
        <button type="button" aria-label="Previous month" disabled={idx(view) <= idx(minV)} onClick={() => shift(-1)}><ChevronLeft size={20} /></button>
        <button type="button" aria-label="Next month" disabled={idx(view) >= idx(maxV)} onClick={() => shift(1)}><ChevronRight size={20} /></button>
      </div>
    </div>
    <div className="pact-end-month" aria-live="polite">{monthLabel(view.y, view.m)}</div>
    <div className="pact-end-grid" role="grid" aria-label={monthLabel(view.y, view.m)}>
      {DOW.map((d, i) => <div key={i} className="pact-end-dow" aria-hidden>{d}</div>)}
      {monthWeeks(view.y, view.m).flat().map(c => {
        const ok = c.iso >= min && c.iso <= max;
        const sel = c.iso === picked;
        return <button key={c.iso} type="button" disabled={!ok} aria-pressed={sel} aria-label={formatEndDate(c.iso)}
          className={`pact-end-day${c.inMonth ? "" : " outside"}${sel ? " selected" : ""}`} onClick={() => setPicked(c.iso)}>{c.day}</button>;
      })}
    </div>
  </NewSheet>;
}
