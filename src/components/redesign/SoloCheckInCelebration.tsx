import { Button } from "@/components/ui/button";
import { soloWeekRow } from "@/lib/personal-streak";

/** Full-screen celebration after a "Just me" check-in (members with no crew). */
export function SoloCheckInCelebration(p: { streak: number; today: string; onInvite: () => void; onJoin: () => void; onClose: () => void }) {
  const days = soloWeekRow(p.today);
  return <div className="redesign-step3 fixed inset-0 z-50 flex flex-col bg-white text-center text-[var(--new-ink)]">
    <div data-scroll-root className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 pt-new-top">
      <ol className="flex items-end justify-center gap-2.5" aria-label="This week">
        {days.map((d) => <li key={d.date} className="flex flex-col items-center gap-2">
          {d.today
            ? <span className="flex h-16 w-[52px] items-center justify-center rounded-[26px] bg-[#7C3AED] text-[24px]" aria-label="Today, checked in">🔥</span>
            : <span className="h-10 w-10 rounded-full bg-[#F0EDE9]" aria-hidden />}
          <span className={`text-[13px] font-bold leading-none ${d.today ? "text-[#7C3AED]" : "text-[var(--new-muted)]"}`}>{d.label}</span>
        </li>)}
      </ol>
      <h1 className="mt-8 text-[30px] font-extrabold leading-[1.15] tracking-[-0.5px]">You're on a {p.streak}-day streak!</h1>
      <p className="mt-2 text-[15px] text-[var(--new-muted)]">Check in again tomorrow to keep it going.</p>
      <section className="mt-8 w-full rounded-[20px] bg-[#F5F0FF] p-5 text-left">
        <h2 className="text-[17px] font-extrabold">Streaks last longer with a crew</h2>
        <p className="mt-1 text-[14px] leading-[1.45] text-[var(--new-muted)]">People who notice when you skip. Invite a friend or join a small crew of people training like you.</p>
      </section>
    </div>
    <div className="shrink-0 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
      <Button variant="ghost" onClick={p.onInvite} className="h-[52px] w-full rounded-full bg-[#7C3AED] text-[17px] font-bold text-white hover:bg-[#7C3AED] hover:text-white">Invite a friend</Button>
      <Button variant="ghost" onClick={p.onJoin} className="mt-2.5 h-[52px] w-full rounded-full bg-[#EDE4FF] text-[17px] font-bold text-[#6D28D9] hover:bg-[#EDE4FF] hover:text-[#6D28D9]">Join a crew</Button>
      <Button variant="ghost" onClick={p.onClose} className="mt-1 h-12 w-full rounded-full text-[16px] font-bold text-[var(--new-ink)]">Not now</Button>
    </div>
  </div>;
}
