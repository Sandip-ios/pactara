import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, Lock } from "lucide-react";
import { newToastApi as toast } from "./new-toast";
import { getFindCrews, joinPublicCrew, requestCrewJoin } from "@/lib/crew-join.functions";
import { publicCrewMeta } from "@/lib/public-crew";
import { FIND_CREW_LEAD_PUBLIC, filterDiscovery, type CrewWeekFilter, type DiscoveryCrew } from "@/lib/crew-join";
import { CrewAvatarOverlap, type RedesignCrewAvatarMember } from "./CrewAvatars";
import { CrewFaceTile } from "./CrewFaceTile";
import { Button } from "@/components/ui/button";
import { NewSheet, NewSheetRow } from "./NewSheet";

const INK = "#1C1917";
const MUTED = "#57534E";
const SOFT = "#F4F2EF";
const LAV = "#EDE4FF";
const LAV_INK = "#6D28D9";

/** Discovery members carry only a first name and an avatar, so the stack keys off the crew. */
export const discoveryAvatars = (crew: DiscoveryCrew): RedesignCrewAvatarMember[] =>
  crew.members.map((m, i) => ({ id: `${crew.id}-${i}`, name: m.firstName, avatarUrl: m.avatarUrl, avatarColor: "" }));

const WEEKS: { value: CrewWeekFilter; label: string }[] = [
  { value: "any", label: "Any" },
  { value: "3", label: "3" },
  { value: "4", label: "4" },
  { value: "5", label: "5" },
  { value: "6+", label: "6+" },
];

const pillStyle = { background: "#FFFFFF", border: "1px solid #E7E3DE", color: INK } as const;

export function NewCrewFindSection() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [week, setWeek] = useState<CrewWeekFilter>("any");
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ["find-crews"], queryFn: () => getFindCrews(), staleTime: 30_000 });
  const ask = useServerFn(requestCrewJoin);
  const joinNow = useServerFn(joinPublicCrew);
  const hasPublic = (data?.crews ?? []).some((c) => c.isPublic);

  const joinPublic = async (crew: DiscoveryCrew) => {
    setBusy(crew.id);
    try {
      await joinNow({ data: { groupId: crew.id } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["find-crews"] }),
        queryClient.invalidateQueries({ queryKey: ["crew-join-goal", crew.id] }),
      ]);
      navigate({ to: "/crews/$groupId", params: { groupId: crew.id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't join right now. Try again.");
      setBusy(null);
    }
  };
  const crews = filterDiscovery(data?.crews ?? [], week, open);

  const join = async (crew: DiscoveryCrew) => {
    setBusy(crew.id);
    try {
      await ask({ data: { groupId: crew.id } });
      toast.success(`Asked to join ${crew.name}.`);
      await queryClient.invalidateQueries({ queryKey: ["find-crews"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't ask right now. Try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="mt-8">
      <h2 className="px-4 text-[20px] font-extrabold" style={{ color: INK }}>Find a crew</h2>
      <p className="mt-1 px-4 text-[14px] leading-[1.45]" style={{ color: MUTED }}>
        {hasPublic ? FIND_CREW_LEAD_PUBLIC : "Anyone can find a crew. Only members see its check-ins, posts and chat."}
      </p>

      <div className="mt-3 flex gap-2 px-4">
        <button
          type="button"
          onClick={() => setPicker(true)}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-bold"
          style={pillStyle}
          aria-label="Filter by workouts a week"
        >
          {week === "any" ? "Workouts a week" : `${week} a week`}
          <ChevronDown size={16} className="!size-4 shrink-0" style={{ color: MUTED }} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-pressed={open}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-bold"
          style={open ? { background: LAV, border: `1px solid ${LAV}`, color: LAV_INK } : pillStyle}
        >
          Spots open
          <ChevronDown size={16} className="!size-4 shrink-0" style={{ color: open ? LAV_INK : MUTED }} aria-hidden />
        </button>
      </div>

      {isLoading && !data ? (
        <div className="mx-4 mt-3 h-[132px] animate-pulse rounded-[20px] bg-white" aria-label="Loading crews" />
      ) : crews.length ? (
        <div className="mt-3">
          {crews.map((crew) => {
            const full = crew.limit !== null && crew.memberCount >= crew.limit;
            return (
              <div key={crew.id} className="crew-find-card">
                <Button variant="ghost" className="crew-find-preview" onClick={() => navigate({ to: "/crews/$groupId/preview", params: { groupId: crew.id } })} aria-label={`Preview ${crew.name}`}>
                  <CrewFaceTile coverUrl={crew.coverUrl} members={crew.members} />
                  <span className="crew-find-copy"><strong>{crew.name}</strong><span>{crew.isPublic ? publicCrewMeta(crew.memberCount) : `${crew.memberCount} members · ${crew.daysPerWeek === 7 ? "daily" : `${crew.daysPerWeek}x a week`}`}</span><small>{crew.recentCheckIns ?? 0} check-ins this week</small></span>
                </Button>
                {crew.isPublic ? <Button variant="ghost" disabled={busy === crew.id} onClick={() => void joinPublic(crew)} className="crew-find-join">{busy === crew.id ? "Joining…" : "Join"}</Button> : full ? <span className="crew-find-full">Full</span> : crew.requested ? <span className="crew-find-full">Requested</span> : <Button variant="ghost" disabled={busy === crew.id} onClick={() => void join(crew)} className="crew-find-ask">{busy === crew.id ? "Asking…" : "Ask to join"}</Button>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mx-4 mt-3 rounded-[20px] bg-white p-5">
          <p className="text-[15px] font-bold" style={{ color: INK }}>No crews to join yet.</p>
          <p className="mt-1 text-[14px] leading-[1.45]" style={{ color: MUTED }}>Start one and invite friends.</p>
        </div>
      )}

      <p className="px-5 pt-1 text-[13px] leading-[1.45]" style={{ color: MUTED }}>
        Ask to join and the person who runs the crew says yes.
      </p>

      <NewSheet open={picker} onOpenChange={setPicker} title="Workouts a week" subtitle="How often the crew wants its people in.">
        <div>
          {WEEKS.map((option) => (
            <NewSheetRow
              key={option.value}
              simple
              title={option.label}
              onClick={() => { setWeek(option.value); setPicker(false); }}
            />
          ))}
        </div>
      </NewSheet>
    </section>
  );
}
