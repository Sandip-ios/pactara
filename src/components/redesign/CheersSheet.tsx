import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MemberProfileLink } from "@/components/profile/MemberProfileLink";
import { getCheerPeople } from "@/lib/cheers-list.functions";
import { cheerRow, filterCheerPeople, type CheerPerson, type CheerTarget } from "@/lib/cheers-list";
import { CrewAvatar } from "./CrewAvatars";
import { FollowPill } from "./FollowPill";
import { NewSheet } from "./NewSheet";

/** New only: who cheered a post or check-in, newest first. */
export function CheersSheet({ open, onOpenChange, target }: { open: boolean; onOpenChange: (open: boolean) => void; target: CheerTarget }) {
  const qc = useQueryClient();
  const load = useServerFn(getCheerPeople);
  const [search, setSearch] = useState("");
  const list = useQuery({
    queryKey: ["cheer-people", target.kind, target.id],
    queryFn: async () => {
      const { people } = await load({ data: target });
      // The rows already carry each follow state, so the pills need no request of their own.
      for (const p of people) if (!p.isSelf) qc.setQueryData(["home-follow", p.id], { relationship: p.relationship, canFollow: p.canFollow });
      return people;
    },
    enabled: open,
    staleTime: 0,
  });
  const people = list.data ?? [];
  const shown = filterCheerPeople(people, search);
  const close = (next: boolean) => { if (!next) setSearch(""); onOpenChange(next); };
  return (
    <NewSheet open={open} onOpenChange={close} title="Cheers" description="People who cheered" centerTitle>
      <label className="new-social-search">
        <Search size={18} aria-hidden />
        <input aria-label="Search" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      <div className="mt-2 min-h-[45dvh]">
        {list.isError ? (
          <div className="new-social-empty" role="alert">
            <p>Couldn't load cheers. Try again.</p>
            <Button variant="ghost" className="mt-2 h-11 px-4 text-[15px] font-bold text-[var(--new-purple)] hover:bg-transparent hover:text-[var(--new-purple)]" onClick={() => void list.refetch()}>Try again</Button>
          </div>
        ) : list.isPending ? (
          <p className="new-social-empty" aria-busy="true">Loading…</p>
        ) : !people.length ? (
          <p className="new-social-empty">No cheers yet</p>
        ) : !shown.length ? (
          <p className="new-social-empty">No matches.</p>
        ) : (
          <ul className="m-0 list-none p-0" aria-label="People who cheered">
            {shown.map((p) => <CheerRow key={p.id} person={p} onOpen={() => close(false)} />)}
          </ul>
        )}
      </div>
    </NewSheet>
  );
}

function CheerRow({ person, onOpen }: { person: CheerPerson; onOpen: () => void }) {
  const row = cheerRow(person);
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="flex min-w-0 flex-1" onClick={onOpen}>
        <MemberProfileLink userId={person.id} isYou={person.isSelf} className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3 text-left">
          <CrewAvatar member={{ id: person.id, name: person.name, avatarUrl: person.avatar, avatarColor: person.avatarColor ?? "#7C3AED" }} size={48} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-bold leading-tight text-[var(--new-ink)]">{row.title}</span>
            {row.subtitle && <span className="mt-0.5 block truncate text-[13px] text-[var(--new-muted)]">{row.subtitle}</span>}
          </span>
        </MemberProfileLink>
      </span>
      {row.showFollow && <FollowPill userId={person.id} />}
    </li>
  );
}
