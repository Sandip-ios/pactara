import { faceTileLayout } from '@/lib/crew-cover';
import { NewAvatarFallback } from './NewAvatarFallback';
export function CrewFaceTile({ coverUrl, members }: { coverUrl?: string | null; members: { avatarUrl: string | null }[] }) {
  return <span className="crew-face-tile" data-layout={faceTileLayout(members.length)} aria-hidden>
    {coverUrl ? <img className="crew-face-cover" src={coverUrl} alt="" /> : members.length ? members.slice(0, 4).map((member, i) => <span key={i}>{member.avatarUrl ? <img src={member.avatarUrl} alt="" /> : <NewAvatarFallback />}</span>) : <span><NewAvatarFallback /></span>}
  </span>;
}
