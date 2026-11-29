import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { allSetIsPrivate } from '@/lib/first-open';
import { NewProfileAvatar } from './NewOwnProfile';
import { ownNewProfileOptions } from './profile-query';
import './first-open.css';

export function AllSetScreen({ username, birthday, isPrivate, onHome }: { username: string | null; birthday: string | null; isPrivate: boolean; onHome: () => void }) {
  const { data: profile } = useQuery(ownNewProfileOptions);
  const firstName = profile?.name.trim().split(/\s+/)[0] || '';
  return <div className="redesign-step3 new-all-set">
    <div className="new-all-set-content" data-scroll-root>
      <div className="new-all-set-avatar"><NewProfileAvatar url={profile?.avatarUrl ?? null} size={96} /></div>
      <h1>You're all set{firstName ? `, ${firstName}` : ''}</h1>
      <p>@{username} · {allSetIsPrivate(isPrivate, birthday) ? 'Private' : 'Public'} profile<br />Your crews, streaks and check-ins came with you.</p>
    </div>
    <div className="new-username-footer new-all-set-footer"><Button className="new-username-continue" onClick={onHome}>Go to Home</Button></div>
  </div>;
}