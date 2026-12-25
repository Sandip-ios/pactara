import { useState } from "react";
import { Check, ChevronDown, ChevronRight, ChevronUp, Moon, Snowflake, Users } from "lucide-react";
import type { TodayCrewInput, TodaySelection } from "@/lib/home-today";
import { restLeftLine } from "@/lib/home-tiles";
import { crewCheckInCountLabel } from "@/lib/public-crew";

const PURPLE = "#7C3AED";
const LIGHT_PURPLE = "#EDE4FF";
const GREEN = "#15803D";
const MUTED = "#57534E";
const CHEVRON = "#8A847E";

/**
 * Home's slim crew line (new version), under the Today tiles: who has checked
 * in, the Check in button, or that today needs no check-in. Workouts and meals
 * live in the tiles above it.
 */
export function NewTodayCard({
  selection,
  crews,
  onRetry,
  onOpenCrew,
  onCheckIn,
  onCheckInAnyway,
  onStartCrew,
  personalStreak,
}: {
  selection: TodaySelection;
  crews: TodayCrewInput[];
  onRetry: () => void;
  onOpenCrew: (id: string) => void;
  onCheckIn: (ids: string[]) => void;
  onCheckInAnyway: (ids: string[]) => void;
  onStartCrew: () => void;
  /** Personal ("Just me") streak, shown when there is no crew. */
  personalStreak?: number;
}) {
  const [open, setOpen] = useState(false);

  if (selection.card === "loading") return <CrewLineLoading />;
  if (selection.card === "error") {
    return (
      <section aria-label="Your crew today" className="mx-3 mt-3 flex min-h-16 items-center gap-3 rounded-[20px] bg-[var(--new-white)] px-3.5 py-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold">Couldn't load today</h2>
          <p className="mt-0.5 text-[12px] text-[var(--new-muted)]">Check your connection and try again.</p>
        </div>
        <button type="button" onClick={onRetry} className="h-10 shrink-0 rounded-full border border-[#D6D3D1] px-4 text-[14px] font-bold">Try again</button>
      </section>
    );
  }

  if (selection.crew === "empty") {
    return (
      <section aria-label="Your crew today" className="mx-3 mt-3 flex min-h-16 items-center gap-3 rounded-[20px] bg-[var(--new-white)] px-3.5 py-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--new-soft)] text-[var(--new-purple)]"><Users size={20} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-extrabold leading-[1.3]">Start or join a crew</p>
          <p className="mt-0.5 text-[13px] text-[#6B6660]">{personalStreak ? `🔥 ${personalStreak}-day personal streak. It comes with you.` : "Friends notice when you show up"}</p>
        </div>
        <button type="button" className="h-10 shrink-0 rounded-full bg-[#EDE4FF] px-4 text-[14px] font-bold text-[#7C3AED]" onClick={onStartCrew}>Find a crew</button>
      </section>
    );
  }

  const single = crews.length === 1;
  const first = crews[0]!;
  const expandable = !single;
  const showCrewList = expandable && open;
  const lastDay = (crew: TodayCrewInput) => (crew.lastDay ? " · last day today" : "");
  const count = (crew: TodayCrewInput) => crewCheckInCountLabel(crew.isPublic === true, crew.checkedInCount, crew.dueCount);

  const checkInButton = (
    <button
      type="button"
      onClick={() => onCheckIn(single ? [first.id] : selection.crew === "multi-not-checked" ? crews.map((crew) => crew.id) : selection.missingCrewIds)}
      className="h-10 shrink-0 rounded-full px-4 text-[14px] font-bold"
      style={{ background: LIGHT_PURPLE, color: PURPLE }}
    >
      Check in
    </button>
  );
  const toggle = expandable ? (open ? <ChevronUp size={16} color={CHEVRON} className="shrink-0" /> : <ChevronDown size={16} color={CHEVRON} className="shrink-0" />) : null;

  let title: string;
  let sub: string | null;
  let icon: React.ReactNode;
  let iconBackground: string;
  let trailing: React.ReactNode = null;
  let onRow: () => void;
  const covered = selection.crew === "single-covered" || selection.crew === "multi-covered";

  if (selection.crew === "single-not-checked" || selection.crew === "multi-not-checked") {
    title = single ? first.name : `Your ${crews.length} crews`;
    sub = single ? `${count(first)}${lastDay(first)}` : crews.some((crew) => !crew.isPublic) ? "Not checked in yet" : null;
    icon = <Users size={20} color={PURPLE} />;
    iconBackground = "var(--new-soft)";
    trailing = checkInButton;
    onRow = () => (expandable ? setOpen((value) => !value) : onOpenCrew(first.id));
  } else if (covered) {
    const freeze = selection.cover === "freeze";
    title = "No check-in needed";
    sub = single ? restLeftLine(first.name, freeze ? undefined : first.restLeft) : freeze ? "Freeze used today" : "Rest day in your crews";
    if (single && freeze) sub = `${first.name} · freeze used today`;
    icon = freeze ? <Snowflake size={19} color="#0369A1" /> : <Moon size={19} color="#0369A1" />;
    iconBackground = "#E0F2FE";
    trailing = single ? <ChevronRight size={18} color={CHEVRON} className="shrink-0" /> : null;
    onRow = () => (single ? onOpenCrew(first.id) : setOpen((value) => !value));
  } else {
    const partial = selection.crew === "multi-partial";
    title = partial ? `Checked in to ${selection.checkedInCrewIds.length} of ${crews.length} crews` : "Checked in";
    sub = single ? `${first.name} · ${count(first)}${lastDay(first)}` : partial ? null : `All ${crews.length} crews`;
    icon = <Check size={19} strokeWidth={3} color={GREEN} />;
    iconBackground = "#DCFCE7";
    trailing = partial && selection.missingCrewIds.length > 0 ? checkInButton : single ? <ChevronRight size={18} color={CHEVRON} className="shrink-0" /> : null;
    onRow = () => (single ? onOpenCrew(first.id) : setOpen((value) => !value));
  }

  return (
    <section aria-label="Your crew today" className="mx-3 mt-3 rounded-[20px] bg-[var(--new-white)]">
      <div className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3.5 py-2.5">
        <button type="button" onClick={onRow} className="flex min-h-11 min-w-0 items-center gap-3 text-left" aria-expanded={expandable ? open : undefined}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: iconBackground }}>{icon}</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1 text-[15px] font-bold leading-[1.25]"><span className="truncate">{title}</span>{toggle}</span>
            {sub ? <span className="mt-0.5 block truncate text-[13px]" style={{ color: MUTED }}>{sub}</span> : null}
          </span>
        </button>
        {trailing}
      </div>
      {showCrewList && (
        <div className="px-3 pb-3">
          <div className="rounded-[14px] bg-[#F7F5F2] px-3">
            <ul>
              {crews.map((crew) => {
                const missing = !crew.isPublic && selection.crew === "multi-partial" && selection.missingCrewIds.includes(crew.id);
                return (
                  <li key={crew.id} className="border-b border-[#EAE6E1] last:border-0">
                    <button type="button" onClick={() => onOpenCrew(crew.id)} className="flex min-h-11 w-full items-center gap-2 py-2 text-left">
                      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{crew.name}</span>
                      <span className={`shrink-0 text-[12px] ${missing ? "font-semibold" : ""}`} style={{ color: missing ? "#C2410C" : MUTED }}>
                        {missing ? "Not checked in yet" : count(crew)}{lastDay(crew)}
                      </span>
                      <ChevronRight size={16} color={CHEVRON} className="shrink-0" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          {selection.crew === "multi-covered" && (
            <div className="flex items-center justify-between gap-2 px-0.5 pt-3">
              <span className="min-w-0 flex-1 text-[12px] text-[var(--new-muted)]">People resting today aren't counted.</span>
              <button type="button" onClick={() => onCheckInAnyway(crews.map((crew) => crew.id))} className="h-8 shrink-0 rounded-full bg-[#EDE4FF] px-3 text-[12px] font-bold text-[#7C3AED]">Check in anyway</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function CrewLineLoading() {
  return (
    <section aria-label="Loading your crew" className="mx-3 mt-3 flex h-16 items-center gap-3 rounded-[20px] bg-[var(--new-white)] px-3.5" aria-hidden>
      <div className="h-10 w-10 animate-pulse rounded-full bg-[#EFEAE4]" />
      <div className="flex-1"><div className="h-4 w-2/5 animate-pulse rounded bg-[#EFEAE4]" /><div className="mt-2 h-3 w-3/5 animate-pulse rounded bg-[#EFEAE4]" /></div>
      <div className="h-10 w-[88px] animate-pulse rounded-full bg-[#EFEAE4]" />
    </section>
  );
}
