import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trophy } from "lucide-react";
import { endCrew } from "@/lib/crew-management.functions";
import type { GroupToday } from "@/lib/group-today.functions";
import { OWNER_ONLY_NOTE, askOwnerLabel, pactCompleteCopy } from "@/lib/pact-cycle";
import { NewConfirm } from "../NewConfirm";
import { newToastApi as toast } from "../new-toast";

/** Home: one card per crew whose pact is past its last day. Renew/End are owner only. */
export function PactCompleteCard({ crew }: { crew: GroupToday }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const end = useServerFn(endCrew);
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copy = pactCompleteCopy({ crew: crew.name, duration: crew.durationDays, start: crew.pactStart, lastDay: crew.pactLastDay, shownUp: crew.shownUp, isOwner: crew.isAdmin });

  return (
    <div className="mx-3.5 mt-3.5 rounded-[16px] border p-3.5" style={{ background: "#FFF7E6", borderColor: "#FCE3B0" }} data-testid="pact-complete-card">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: "#FDECC8" }}><Trophy size={20} color="#B45309" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-extrabold leading-[1.3]">{copy.title}</p>
          <p className="mt-0.5 text-[13px] leading-[1.4] text-[var(--new-muted)]">{copy.sub}</p>
        </div>
      </div>
      {crew.isAdmin ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => void navigate({ to: "/crews/$groupId/next-pact", params: { groupId: crew.id } })} className="h-10 rounded-full bg-[#7C3AED] text-[14px] font-bold text-white">Renew pact</button>
          <button type="button" onClick={() => { setError(null); setEnding(true); }} className="h-10 rounded-full border border-[#D6D3D1] bg-white text-[14px] font-bold text-[var(--new-ink)]">End crew</button>
        </div>
      ) : (
        <>
          <button type="button" onClick={() => void navigate({ to: "/chat/$groupId", params: { groupId: crew.id } })} className="mt-3 h-10 w-full rounded-full border border-[#D6D3D1] bg-white text-[14px] font-bold text-[var(--new-ink)]">{askOwnerLabel(crew.ownerFirstName)}</button>
          <p className="mt-2 text-center text-[12px] text-[var(--new-muted)]">{OWNER_ONLY_NOTE}</p>
        </>
      )}
      <NewConfirm open={ending} onOpenChange={setEnding} title={`End ${crew.name}?`} subtitle="Everyone loses access to its check-ins, posts and chat. Each person keeps their own streak and workouts." action="End crew" busy={busy} error={error} onConfirm={async () => {
        setBusy(true); setError(null);
        try {
          await end({ data: { groupId: crew.id } });
          setEnding(false);
          queryClient.setQueriesData<{ groups: GroupToday[]; firstName: string }>({ queryKey: ["groups-today"] }, (old) => old ? { ...old, groups: old.groups.filter((g) => g.id !== crew.id) } : old);
          void queryClient.invalidateQueries({ refetchType: "none" });
          toast.success(`${crew.name} ended.`);
        } catch (e) { setError(e instanceof Error ? e.message : "Couldn't end this crew. Try again."); }
        finally { setBusy(false); }
      }} />
    </div>
  );
}
