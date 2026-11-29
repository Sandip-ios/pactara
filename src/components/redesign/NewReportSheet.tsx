import { useEffect, useState } from "react";
import { reportReasons, type SafetyReport } from "@/lib/safety-rules";
import { NewSheet, NewSheetButton } from "./NewSheet";

/** The new-version report sheet (reasons + optional details), for targets with no single person to block. */
export function NewReportSheet({ open, onOpenChange, title, subtitle, onSend }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; subtitle: string; onSend: (r: { reason: SafetyReport["reason"]; details: string }) => Promise<void> }) {
  const [reason, setReason] = useState<SafetyReport["reason"] | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setReason(null); setDetails(""); } }, [open]);
  const send = async () => {
    if (!reason || busy) return;
    setBusy(true);
    try { await onSend({ reason, details: details.trim() }); } finally { setBusy(false); }
  };
  return (
    <NewSheet open={open} onOpenChange={(o) => { if (!busy) onOpenChange(o); }} title={title} subtitle={subtitle}>
      <div role="radiogroup" aria-label="Reason">
        {reportReasons.map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={reason === value} className="new-report-radio" onClick={() => setReason(value)}><span>{label}</span><span className={`new-report-dot${reason === value ? " on" : ""}`} aria-hidden /></button>)}
      </div>
      <textarea className="new-report-details" value={details} maxLength={500} placeholder="Add details (optional)" aria-label="Add details (optional)" onChange={(e) => setDetails(e.target.value)} />
      <NewSheetButton disabled={!reason || busy} onClick={() => void send()}>Send report</NewSheetButton>
    </NewSheet>
  );
}
